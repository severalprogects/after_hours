import { RECONNECT_TIMEOUT_MS } from '@after-hours/game-rules';
import {
    decodeEvent,
    encode,
    type EventData,
    type Command,
    type Lobby,
    type Match,
    type Refusal,
} from '@after-hours/protocol';
import type { RaceState } from '@after-hours/shared';
import type { Result } from '@after-hours/shared';

const STORAGE_KEY: string = 'after_hours.session.v3';
const OPEN_TIMEOUT_MS: number = 7000;
type Credentials = Extract<EventData, { type: 'SESSION' }>;

export interface RoomView {
    show(room: Lobby, id: string, game: Match): void;
    frame(race: RaceState, correct: boolean): void;
    clock(at: number, sent?: number): void;
    pending(retry: boolean): void;
    failed(reason: Refusal | 'OFFLINE' | 'LEFT'): void;
}

function readSession(): Credentials | null {
    const raw: string | null = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
        return null;
    }
    const result: Result<EventData, Refusal> = decodeEvent(raw);
    return result.success && result.data.type === 'SESSION' ? result.data : null;
}

/** Поддерживает один канал комнаты и игнорирует поздние события старого соединения. */
export class RoomConnection {
    private readonly view: RoomView;
    private socket: WebSocket | null = null;
    private session: Credentials | null = null;
    private deadline: number | null = null;
    private timer: number | undefined;
    private attempts: number = 0;

    public constructor(view: RoomView) {
        this.view = view;
    }

    /** Восстанавливает только сеанс этой вкладки. */
    public restore(): void {
        if (this.socket) {
            return;
        }
        this.session = readSession();
        if (this.session) {
            this.deadline = Date.now() + RECONNECT_TIMEOUT_MS;
            this.resume();
        }
    }

    /** Пустой код означает запрос создания. Код выдаёт сервер. */
    public join(name: string, code: string): void {
        if (this.socket || this.session) {
            return;
        }
        this.open(code, { type: 'JOIN', name });
    }

    /** Отправляет команду только через актуальное подключение. */
    public send(command: Command): void {
        if (this.socket?.readyState === WebSocket.OPEN) {
            if (command.type === 'MOVE' && this.socket.bufferedAmount > 4096) {
                return;
            }
            this.socket.send(encode(command));
        }
    }

    /** Явный выход отзывает сеанс, в отличие от обновления страницы. */
    public leave(): void {
        this.send({ type: 'LEAVE' });
        this.stop('LEFT');
    }

    /** Закрывает текущий канал при выгрузке страницы, сохраняя право возврата. */
    public pause(): void {
        window.clearTimeout(this.timer);
        const socket: WebSocket | null = this.socket;
        this.socket = null;
        socket?.close();
    }

    private open(code: string, command: Command): void {
        this.view.pending(command.type === 'RESUME');
        const url: URL = new URL('/api/rooms' + (code ? '/' + code : ''), location.origin);
        url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const socket: WebSocket = new WebSocket(url);
        this.socket = socket;
        this.watchTimeout(socket);
        this.listen(socket, command);
    }

    private watchTimeout(socket: WebSocket): void {
        const wait: number = this.deadline
            ? Math.min(OPEN_TIMEOUT_MS, this.deadline - Date.now())
            : OPEN_TIMEOUT_MS;
        this.timer = window.setTimeout((): void => {
            if (this.socket === socket) {
                this.pause();
                this.retry();
            }
        }, wait);
    }

    private listen(socket: WebSocket, command: Command): void {
        socket.onopen = (): void => {
            if (this.socket === socket) {
                this.send(command);
            }
        };
        socket.onmessage = (event: MessageEvent<unknown>): void => {
            if (this.socket === socket) {
                this.receive(event.data);
            }
        };
        socket.onclose = (): void => {
            if (this.socket === socket) {
                this.socket = null;
                this.retry();
            }
        };
    }

    private receive(raw: unknown): void {
        const decoded: Result<EventData, Refusal> = decodeEvent(raw);
        if (!decoded.success) {
            this.stop(decoded.error);
            return;
        }
        const event: EventData = decoded.data;
        if (event.type === 'ERROR') {
            this.stop(event.reason);
            return;
        }
        if (event.type === 'SESSION') {
            this.session = event;
            sessionStorage.setItem(STORAGE_KEY, encode(event));
            return;
        }
        if (event.type === 'PONG') {
            this.view.clock(event.at, event.time);
            return;
        }
        if (event.type === 'FRAME') {
            this.view.frame(event.race, event.correct);
            return;
        }
        this.entered(event);
    }

    private entered(event: Extract<EventData, { type: 'ROOM_STATE' }>): void {
        this.view.clock(event.at);
        if (!this.session || this.session.code !== event.room.code) {
            this.stop('INVALID_SESSION');
            return;
        }
        window.clearTimeout(this.timer);
        this.deadline = null;
        this.attempts = 0;
        this.view.show(event.room, this.session.session.playerId, event.game);
    }

    private retry(): void {
        window.clearTimeout(this.timer);
        if (!this.session) {
            this.stop('OFFLINE');
            return;
        }
        this.deadline ??= Date.now() + RECONNECT_TIMEOUT_MS;
        this.view.pending(true);
        const delay: number = Math.min(
            300 * 2 ** this.attempts++,
            3000,
            this.deadline - Date.now(),
        );
        this.timer = window.setTimeout((): void => this.resume(), delay);
    }

    private resume(): void {
        if (!this.session || !this.deadline || Date.now() >= this.deadline) {
            this.stop('TIMEOUT');
            return;
        }
        this.open(this.session.code, { type: 'RESUME', session: this.session.session });
    }

    private stop(reason: Refusal | 'OFFLINE' | 'LEFT'): void {
        this.pause();
        this.session = null;
        this.attempts = 0;
        this.deadline = null;
        sessionStorage.removeItem(STORAGE_KEY);
        this.view.failed(reason);
    }
}
