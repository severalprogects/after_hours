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

test('Повтор входа не создаёт место, обрыв сохраняет состав и передаёт права', async (): Promise<void> => {
    const host: Client = await join();
    const guest: Client = await join(host.room.code);
    const duplicate: EventData = await send(guest.socket, { type: 'JOIN', name: 'Повтор' });
    expect(duplicate).toMatchObject({ type: 'ROOM_STATE', room: guest.room });
    const waiting: Promise<Lobby> = state(guest.socket);
    host.socket.send(encode({ type: 'PLAYER_READY', ready: true }));
    const ready: Lobby = await waiting;
    expect(ready.players[0]?.ready).toBe(true);
    expect(ready.players[1]?.ready).toBe(false);
    expect(JSON.stringify(ready)).not.toContain(host.session.token);
    const offline: Promise<Lobby> = state(guest.socket);
    host.socket.close(1000);
    const room: Lobby = await offline;
    expect(room.ownerId).toBe(guest.session.playerId);
    expect(room.players[0]).toMatchObject({ connected: false, ready: false });
    const back: Client = await join(room.code, host.session);
    expect(back.session).toEqual(host.session);
    expect(back.room.players).toHaveLength(2);
    expect(back.room.players[0]).toMatchObject({ connected: true, id: host.session.playerId });
    expect(back.room.ownerId).toBe(guest.session.playerId);
});

test('Подмена ключа не вытесняет игрока, возврат переводит его на один сокет', async (): Promise<void> => {
    const host: Client = await join();
    const code: string = host.room.code;
    const fake: Session = { playerId: host.session.playerId, token: crypto.randomUUID() };
    expect(await send(await open(code), { type: 'RESUME', session: fake })).toEqual({
        type: 'ERROR',
        reason: 'INVALID_SESSION',
    });
    const old: Promise<EventData> = next(host.socket);
    const back: Client = await join(code, host.session);
    expect(await old).toEqual({ type: 'ERROR', reason: 'SESSION_REPLACED' });
    expect(back.room.players).toHaveLength(1);
    const active: Promise<Lobby> = state(back.socket);
    back.socket.send(encode({ type: 'PLAYER_READY', ready: true }));
    expect((await active).players[0]).toMatchObject({ connected: true, ready: true });
});

test('Выход отзывает ключ, а до входа нельзя назначить готовность', async (): Promise<void> => {
    const host: Client = await join();
    const guest: Client = await join(host.room.code);
    const left: Promise<Lobby> = state(guest.socket);
    host.socket.send(encode({ type: 'LEAVE' }));
    expect((await left).ownerId).toBe(guest.session.playerId);
    const code: string = guest.room.code;
    expect(await send(await open(code), { type: 'RESUME', session: host.session })).toEqual({
        type: 'ERROR',
        reason: 'INVALID_SESSION',
    });
    expect(await send(await open(code), { type: 'PLAYER_READY', ready: true })).toEqual({
        type: 'ERROR',
        reason: 'INVALID_MESSAGE',
    });
});

test('Сервер сообщает о несовместимой версии, повреждённый пакет не занимает место', async (): Promise<void> => {
    const host: Client = await join();
    for (const raw of ['{', JSON.stringify({ version: 1, data: {} })]) {
        const socket: WebSocket = await open(host.room.code);
        const reply: Promise<EventData> = next(socket);
        socket.send(raw);
        expect(await reply).toEqual({
            type: 'ERROR',
            reason: raw === '{' ? 'INVALID_MESSAGE' : 'VERSION_MISMATCH',
        });
    }
    const guest: Client = await join(host.room.code);
    expect(guest.room.players).toHaveLength(2);
});

async function recover(host: Client): Promise<Extract<EventData, { type: 'ROOM_STATE' }>> {
    const resumed: WebSocket = await open(host.room.code);
    await send(resumed, { type: 'RESUME', session: host.session });
    const snapshot: EventData = await next(resumed);
    if (snapshot.type !== 'ROOM_STATE') {
        throw new Error('Нет состояния после возврата.');
    }
    return snapshot;
}
test('Worker назначает общий старт и не принимает нового игрока во время заезда', async (): Promise<void> => {
    const host: Client = await join();
    const socket: WebSocket = host.socket;
    await send(socket, { type: 'PLAYER_READY', ready: true });
    const loading: EventData = await send(socket, { type: 'START' });
    if (loading.type !== 'ROOM_STATE' || !loading.game.race) {
        throw new Error('Загрузка не началась.');
    }
    expect(loading.game.race.startAt).toBeNull();
    const raceId: string = loading.game.race.id;
    const started: EventData = await send(socket, { type: 'LOADED', raceId });
    if (started.type !== 'ROOM_STATE' || !started.game.race) {
        throw new Error('Нет отсчёта старта.');
    }
    expect(started.game.race.startAt).toBeGreaterThanOrEqual(started.at + 2900);
    const guest: WebSocket = await open(host.room.code);
    expect(await send(guest, { type: 'JOIN', name: 'Поздний вход' })).toEqual({
        type: 'ERROR',
        reason: 'RACE_BUSY',
    });
    socket.send(encode({ type: 'MOVE', seq: 1, raceId, pose: { x: -3, z: 1, yaw: 0, speed: 12 } }));
    const reply: EventData = await send(socket, { type: 'PING', time: 123 });
    expect(reply).toMatchObject({ type: 'PONG', time: 123 });
    const snapshot: Extract<EventData, { type: 'ROOM_STATE' }> = await recover(host);
    expect(snapshot.game.race?.drivers[0]?.seq).toBe(0);
    expect(snapshot.game.race?.startAt).toBe(started.game.race.startAt);
});
