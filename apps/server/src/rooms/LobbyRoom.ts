import { RaceControl, type SavedRace } from '../race/RaceControl';
import { NETWORK_HZ, type MoveResult, type Heat } from '@after-hours/game-rules';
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
    game: SavedRace;
}

/** В одном объекте работает одна комната. Изменение состава и выдача места выполняются синхронно. */
export class LobbyRoom extends DurableObject<unknown> {
    private readonly roster: Roster;
    private code: string;
    private readonly game: RaceControl;
    private lastFrame: number = 0;

    public constructor(ctx: DurableObjectState, env: unknown) {
        super(ctx, env);
        const saved: SavedRoom | undefined = ctx.storage.kv.get<SavedRoom>('lobby');
        this.roster = new Roster(saved?.roster);
        this.game = new RaceControl(this.roster, saved?.game);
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
            if (this.game.heat) {
                end(socket, 'RACE_BUSY');
                return;
            }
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
                if (!this.game.heat && this.roster.ready(id, command.ready)) {
                    this.publish();
                }
                return;
            case 'JOIN':
            case 'RESUME':
                // Повтор первого пакета не должен создавать второе место.
                this.sendSnapshot(socket);
                return;
            case 'PING':
                socket.send(encode({ type: 'PONG', time: command.time, at: Date.now() }));
                return;
            case 'MOVE':
                this.drive(socket, id, command);
                return;
            default:
                if (this.game.command(id, command)) {
                    this.publish();
                }
        }
    }

    private drive(
        socket: WebSocket,
        id: string,
        command: Extract<Command, { type: 'MOVE' }>,
    ): void {
        const heat: Heat | null = this.game.heat;
        if (!heat) {
            return;
        }
        const now: number = Date.now();
        const result: MoveResult = heat.move(id, command, now);
        if (result === 'ignored') {
            return;
        }
        if (result === 'invalid') {
            socket.send(encode({ type: 'FRAME', race: heat.race, at: now, correct: true }));
            return;
        }
        if (result === 'gate') {
            this.save();
            this.schedule();
            if (heat.race.finished) {
                this.publish();
                return;
            }
        }
        this.broadcastFrame(heat, now);
    }

    private broadcastFrame(heat: Heat, now: number): void {
        if (now - this.lastFrame < 1000 / NETWORK_HZ - 4) {
            return;
        }
        this.lastFrame = now;
        const packet: string = encode({ type: 'FRAME', race: heat.race, at: now, correct: false });
        for (const other of this.ctx.getWebSockets()) {
            if (other.readyState === WebSocket.OPEN && peer(other).state === 'joined') {
                other.send(packet);
            }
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
        const expired: boolean = this.roster.expire(now);
        if (expired || this.game.tick(now)) {
            this.publish();
        }
    }

    private schedule(): void {
        let deadline: number | null = this.roster.deadline;
        if (this.game.deadline !== null) {
            deadline = Math.min(deadline ?? Infinity, this.game.deadline);
        }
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
                game: this.game.save(),
            });
        } else {
            this.ctx.storage.kv.delete('lobby');
        }
    }

    private sendSnapshot(socket: WebSocket): void {
        if (socket.readyState === WebSocket.OPEN && peer(socket).state === 'joined') {
            socket.send(
                encode({
                    type: 'ROOM_STATE',
                    room: this.roster.snapshot(this.code),
                    game: this.game.view(),
                    at: Date.now(),
                }),
            );
        }
    }

    private publish(): void {
        this.game.reconcile(Date.now());
        this.save();
        this.schedule();
        for (const socket of this.ctx.getWebSockets()) {
            this.sendSnapshot(socket);
        }
    }
}
