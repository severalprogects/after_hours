import { DurableObject } from 'cloudflare:workers';
import {
    decodeCommand,
    encode,
    type Command,
    type Session,
    type Refusal,
} from '@after-hours/protocol';
import type { Result } from '@after-hours/shared';
import { Roster, type RosterData } from '../players/Roster';
import { end, peer, type Peer } from '../network/Peer';

const HANDSHAKE_MS: number = 10000;
const MAX_CONNECTIONS: number = 16;

interface SavedRoom {
    code: string;
    roster: RosterData;
}

/** В одном объекте работает одна комната. Изменение состава и выдача места выполняются синхронно. */
export class LobbyRoom extends DurableObject<unknown> {
    private readonly roster: Roster;
    private code: string;

    public constructor(ctx: DurableObjectState, env: unknown) {
        super(ctx, env);
        const saved: SavedRoom | undefined = ctx.storage.kv.get<SavedRoom>('lobby');
        this.roster = new Roster(saved?.roster);
        this.code = saved?.code ?? '';
        const online: Set<string> = new Set();
        for (const socket of ctx.getWebSockets()) {
            const info: Peer = peer(socket);
            if (info.state === 'joined') {
                online.add(info.id);
            }
        }
        const now: number = Date.now();
        for (const seat of this.roster.data.seats) {
            if (!online.has(seat.id)) {
                this.roster.disconnect(seat.id, now);
            }
        }
        if (saved) {
            this.save();
            this.schedule();
        }
    }

    /** Принимает соединение. Место выдаётся после первой проверенной команды. */
    public override fetch(request: Request): Response {
        const creating: boolean = new URL(request.url).pathname === '/api/rooms';
        const sockets: WebSocket[] = this.ctx.getWebSockets();
        this.cleanup();
        if (creating && (this.roster.size > 0 || sockets.length > 0)) {
            return new Response(null, { status: 409 });
        }
        if (sockets.length >= MAX_CONNECTIONS) {
            return new Response(null, { status: 429 });
        }
        this.code = this.ctx.id.name ?? this.code;
        const pair: InstanceType<typeof WebSocketPair> = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({
            state: 'pending',
            creating,
            until: Date.now() + HANDSHAKE_MS,
        });
        this.schedule();
        return new Response(null, { status: 101, webSocket: pair[0] });
    }

    /** Привязывает команды к назначенному сервером месту. */
    public override webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): void {
        this.cleanup();
        const info: Peer = peer(socket);
        if (info.state === 'closed') {
            return;
        }
        const command: Result<Command, Refusal> = decodeCommand(raw);
        if (!command.success) {
            this.remove(socket, false, command.error);
            return;
        }
        if (info.state === 'pending') {
            this.enter(socket, info.creating, command.data);
            return;
        }
        this.handle(socket, info.id, command.data);
    }

    /** Отличает обрыв от ранее обработанной команды выхода. */
    public override webSocketClose(socket: WebSocket): void {
        this.remove(socket, false);
    }
    /** Обрыв и ошибка для одного сокета обрабатываются один раз. */
    public override webSocketError(socket: WebSocket): void {
        this.remove(socket, false);
    }
    /** Ближайший срок освобождает место без постоянного опроса. */
    public override alarm(): void {
        this.cleanup();
        this.schedule();
    }

    private enter(socket: WebSocket, creating: boolean, command: Command): void {
        let result: Result<Session, Refusal>;
        if (command.type === 'JOIN') {
            if (!creating && !this.roster.size) {
                end(socket, 'ROOM_NOT_FOUND');
                return;
            }
            result = this.roster.join(command.name, {
                playerId: crypto.randomUUID(),
                token: crypto.randomUUID(),
            });
        } else if (!creating && command.type === 'RESUME') {
            result = this.roster.resume(command.session, Date.now());
        } else {
            end(socket, 'INVALID_MESSAGE');
            return;
        }
        if (!result.success) {
            end(socket, result.error);
            return;
        }
        this.bind(socket, result.data);
    }

    private bind(socket: WebSocket, session: Session): void {
        for (const other of this.ctx.getWebSockets()) {
            const previous: Peer = peer(other);
            if (previous.state === 'joined' && previous.id === session.playerId) {
                end(other, 'SESSION_REPLACED');
            }
        }
        socket.serializeAttachment({ state: 'joined', id: session.playerId });
        socket.send(encode({ type: 'SESSION', code: this.code, session }));
        this.publish();
    }

    private handle(socket: WebSocket, id: string, command: Command): void {
        switch (command.type) {
            case 'LEAVE':
                this.remove(socket, true);
                return;
            case 'PLAYER_READY':
                if (this.roster.ready(id, command.ready)) {
                    this.publish();
                }
                return;
            case 'JOIN':
            case 'RESUME':
                // Повтор первого пакета не должен создавать второе место.
                this.sendSnapshot(socket);
        }
    }

    private remove(socket: WebSocket, leave: boolean, reason?: Refusal): void {
        const info: Peer = peer(socket);
        if (info.state === 'closed') {
            return;
        }
        end(socket, reason);
        if (info.state !== 'joined') {
            return;
        }
        if (leave) {
            this.roster.leave(info.id);
        } else {
            this.roster.disconnect(info.id, Date.now());
        }
        this.publish();
    }

    private cleanup(): void {
        const now: number = Date.now();
        for (const socket of this.ctx.getWebSockets()) {
            const info: Peer = peer(socket);
            if (info.state === 'pending' && info.until <= now) {
                end(socket, 'TIMEOUT');
            }
        }
        if (this.roster.expire(now)) {
            this.publish();
        }
    }

    private schedule(): void {
        let deadline: number | null = this.roster.deadline;
        for (const socket of this.ctx.getWebSockets()) {
            const info: Peer = peer(socket);
            if (info.state === 'pending') {
                deadline = Math.min(deadline ?? info.until, info.until);
            }
        }
        if (deadline === null) {
            this.ctx.waitUntil(this.ctx.storage.deleteAlarm());
        } else {
            this.ctx.waitUntil(this.ctx.storage.setAlarm(deadline));
        }
    }

    private save(): void {
        if (this.roster.size) {
            this.ctx.storage.kv.put<SavedRoom>('lobby', {
                code: this.code,
                roster: this.roster.data,
            });
        } else {
            this.ctx.storage.kv.delete('lobby');
        }
    }

    private sendSnapshot(socket: WebSocket): void {
        if (socket.readyState === WebSocket.OPEN && peer(socket).state === 'joined') {
            socket.send(encode({ type: 'ROOM_STATE', room: this.roster.snapshot(this.code) }));
        }
    }

    private publish(): void {
        this.save();
        this.schedule();
        for (const socket of this.ctx.getWebSockets()) {
            this.sendSnapshot(socket);
        }
    }
}
