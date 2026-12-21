import { SELF } from 'cloudflare:test';
import { roomStatusSchema, type RoomStatus } from '@after-hours/protocol';
import { expect, test } from 'vitest';

function connect(code: string): Promise<Response> {
    return SELF.fetch('https://local.test/api/rooms/' + code, {
        headers: { Upgrade: 'websocket' },
    });
}

function nextStatus(socket: WebSocket): Promise<RoomStatus> {
    return new Promise<RoomStatus>(
        (resolve: (data: RoomStatus) => void, reject: (error: unknown) => void): void => {
            socket.addEventListener(
                'message',
                (event: MessageEvent): void => {
                    try {
                        resolve(roomStatusSchema.parse(JSON.parse(String(event.data))));
                    } catch (error: unknown) {
                        reject(error);
                    }
                },
                { once: true },
            );
        },
    );
}

async function join(code: string, count: number): Promise<WebSocket> {
    const response: Response = await connect(code);
    expect(response.status).toBe(101);
    const socket: WebSocket | null = response.webSocket;
    if (!socket) {
        throw new Error('Подключение отклонено.');
    }
    const status: Promise<RoomStatus> = nextStatus(socket);
    socket.accept();
    expect(await status).toMatchObject({ code: code.slice(0, 6), count, capacity: 6 });
    return socket;
}

test('Worker различает доступность, неверный код и отсутствие WebSocket', async (): Promise<void> => {
    const health: Response = await SELF.fetch('https://local.test/api/health');
    expect(await health.json()).toEqual({ version: 1 });
    expect((await connect('abc')).status).toBe(404);
    expect((await SELF.fetch('https://local.test/api/rooms/TEST01')).status).toBe(426);
    expect((await connect('TEST01')).status).toBe(404);
});

test('Комната сообщает о входе и выходе, коды изолированы', async (): Promise<void> => {
    const host: WebSocket = await join('ROOM01?create=1', 1);
    const independent: WebSocket = await join('ROOM02?create=1', 1);
    expect((await connect('ROOM01?create=1')).status).toBe(409);
    const joined: Promise<RoomStatus> = nextStatus(host);
    const guest: WebSocket = await join('ROOM01', 2);
    expect((await joined).count).toBe(2);
    const left: Promise<RoomStatus> = nextStatus(host);
    guest.close(1000);
    expect((await left).count).toBe(1);
    host.close(1000);
    independent.close(1000);
});

test('Шесть участников входят, седьмой получает отказ', async (): Promise<void> => {
    const players: WebSocket[] = [await join('FULL01?create=1', 1)];
    try {
        for (let count: number = 2; count <= 6; count++) {
            players.push(await join('FULL01', count));
        }
        const response: Response = await connect('FULL01');
        expect(response.status).toBe(409);
        expect(await response.text()).toBe('ROOM_FULL');
    } finally {
        for (const player of players) {
            player.close(1000);
        }
    }
});

test('Из двух одновременных заявок на последнее место проходит одна', async (): Promise<void> => {
    const players: WebSocket[] = [await join('LAST01?create=1', 1)];
    try {
        for (let count: number = 2; count < 6; count++) {
            players.push(await join('LAST01', count));
        }
        const replies: Response[] = await Promise.all([connect('LAST01'), connect('LAST01')]);
        for (const reply of replies) {
            if (reply.webSocket) {
                reply.webSocket.accept();
                players.push(reply.webSocket);
            }
        }
        expect(replies.map((reply: Response): number => reply.status).sort()).toEqual([101, 409]);
    } finally {
        for (const player of players) {
            player.close(1000);
        }
    }
});
