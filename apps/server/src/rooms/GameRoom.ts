import { DurableObject } from 'cloudflare:workers';
import { MAX_PLAYERS } from '@after-hours/game-rules';
import { PROTOCOL_VERSION, type RoomStatus } from '@after-hours/protocol';

/** Проверка сетевой инфраструктуры. Участник здесь соответствует открытому соединению. */
export class GameRoom extends DurableObject {
    /** Вход и резервирование места выполняются без паузы между проверкой и приёмом. */
    public override fetch(request: Request): Response {
        const count: number = this.active().length;
        const creating: boolean = new URL(request.url).searchParams.get('create') === '1';
        if (creating && count > 0) {
            return new Response('ROOM_EXISTS', { status: 409 });
        }
        if (!creating && count === 0) {
            return new Response('ROOM_NOT_FOUND', { status: 404 });
        }
        if (count >= MAX_PLAYERS) {
            return new Response('ROOM_FULL', { status: 409 });
        }
        const pair: InstanceType<typeof WebSocketPair> = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        this.broadcast();
        return new Response(null, { status: 101, webSocket: pair[0] });
    }

    /** В стенде клиент только получает состояние комнаты. */
    public override webSocketMessage(socket: WebSocket): void {
        socket.close(1008, 'UNSUPPORTED_MESSAGE');
    }

    /** Обновляет число подключений, когда участник закрыл вкладку. */
    public override webSocketClose(socket: WebSocket): void {
        socket.close(1000);
        this.broadcast();
    }

    /** Обновляет состояние оставшихся подключений после сбоя. */
    public override webSocketError(socket: WebSocket): void {
        socket.close(1011);
        this.broadcast();
    }

    private active(): WebSocket[] {
        return this.ctx
            .getWebSockets()
            .filter((socket: WebSocket): boolean => socket.readyState === WebSocket.OPEN);
    }

    private broadcast(): void {
        const peers: WebSocket[] = this.active();
        const state: RoomStatus = {
            version: PROTOCOL_VERSION,
            code: this.ctx.id.name ?? '',
            count: peers.length,
            capacity: MAX_PLAYERS,
        };
        const message: string = JSON.stringify(state);
        for (const socket of peers) {
            socket.send(message);
        }
    }
}
