import { SELF } from 'cloudflare:test';
import {
    encode,
    decodeEvent,
    LOBBY_VERSION,
    type Session,
    type Lobby,
    type EventData,
    type Command,
    type Refusal,
} from '@after-hours/protocol';
import type { Result } from '@after-hours/shared';
import { expect, test, afterEach } from 'vitest';

const connections: WebSocket[] = [];
afterEach((): void => {
    for (const socket of connections.splice(0)) {
        if (socket.readyState === WebSocket.OPEN) {
            socket.close(1000);
        }
    }
});

interface Client {
    socket: WebSocket;
    session: Session;
    room: Lobby;
}

function fetchRoom(code?: string): Promise<Response> {
    return SELF.fetch('https://local.test/api/rooms' + (code ? '/' + code : ''), {
        headers: { Upgrade: 'websocket' },
    });
}

async function open(code?: string): Promise<WebSocket> {
    const response: Response = await fetchRoom(code);
    const socket: WebSocket | null = response.webSocket;
    if (!socket) {
        throw new Error('Отклонено подключение ' + response.status);
    }
    socket.accept();
    connections.push(socket);
    return socket;
}

function next(socket: WebSocket): Promise<EventData> {
    return new Promise<EventData>(
        (resolve: (event: EventData) => void, reject: (error: Error) => void): void => {
            socket.addEventListener(
                'message',
                (message: MessageEvent): void => {
                    const event: Result<EventData, Refusal> = decodeEvent(message.data);
                    if (event.success) {
                        resolve(event.data);
                    } else {
                        reject(new Error(event.error));
                    }
                },
                { once: true },
            );
        },
    );
}

async function state(socket: WebSocket): Promise<Lobby> {
    const reply: EventData = await next(socket);
    if (reply.type !== 'ROOM_STATE') {
        throw new Error('Ожидалось состояние, получено ' + reply.type);
    }
    return reply.room;
}

function send(socket: WebSocket, command: Command): Promise<EventData> {
    const message: Promise<EventData> = next(socket);
    socket.send(encode(command));
    return message;
}

async function join(code?: string, session?: Session): Promise<Client> {
    const socket: WebSocket = await open(code);
    const reply: EventData = await send(
        socket,
        session ? { type: 'RESUME', session } : { type: 'JOIN', name: 'Пилот' },
    );
    if (reply.type !== 'SESSION') {
        throw new Error('Ожидался сеанс, получено ' + JSON.stringify(reply));
    }
    const room: Lobby = await state(socket);
    expect(room.code).toBe(reply.code);
    return { socket, room, session: reply.session };
}

async function fill(count: number): Promise<Client> {
    const host: Client = await join();
    for (let index: number = 1; index < count; index++) {
        const player: Client = await join(host.room.code);
        expect(player.room.players).toHaveLength(index + 1);
    }
    return host;
}

test('Worker различает доступность, неверный код и отсутствие WebSocket', async (): Promise<void> => {
    const health: Response = await SELF.fetch('https://local.test/api/health');
    expect(await health.json()).toEqual({ version: LOBBY_VERSION });
    expect((await fetchRoom('abc')).status).toBe(404);
    expect((await SELF.fetch('https://local.test/api/rooms/TEST01')).status).toBe(426);
    const socket: WebSocket = await open('TEST01');
    expect(await send(socket, { type: 'JOIN', name: 'Гость' })).toEqual({
        type: 'ERROR',
        reason: 'ROOM_NOT_FOUND',
    });
});

test('Комната сообщает о входе и выходе, коды изолированы', async (): Promise<void> => {
    const host: Client = await join();
    const other: Client = await join();
    expect(other.room.code).not.toBe(host.room.code);
    const joined: Promise<Lobby> = state(host.socket);
    const guest: Client = await join(host.room.code);
    expect((await joined).players).toHaveLength(2);
    const left: Promise<Lobby> = state(host.socket);
    guest.socket.send(encode({ type: 'LEAVE' }));
    expect((await left).players).toHaveLength(1);
    expect(other.room.players).toHaveLength(1);
});

test('Шесть участников входят, седьмой получает отказ', async (): Promise<void> => {
    const host: Client = await fill(6);
    expect(await send(await open(host.room.code), { type: 'JOIN', name: 'Гость' })).toEqual({
        type: 'ERROR',
        reason: 'ROOM_FULL',
    });
});

test('Из двух одновременных заявок на последнее место проходит одна', async (): Promise<void> => {
    const host: Client = await fill(5);
    const sockets: WebSocket[] = await Promise.all([open(host.room.code), open(host.room.code)]);
    const replies: EventData[] = await Promise.all(
        sockets.map((socket: WebSocket): Promise<EventData> =>
            send(socket, { type: 'JOIN', name: 'Пилот' }),
        ),
    );
    expect(replies.map((reply: EventData): string => reply.type).sort()).toEqual([
        'ERROR',
        'SESSION',
    ]);
    expect(replies).toContainEqual({ type: 'ERROR', reason: 'ROOM_FULL' });
});
