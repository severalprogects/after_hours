import { MAX_PLAYERS, RECONNECT_TIMEOUT_MS } from '@after-hours/game-rules';
import type { Session, Lobby, Member, Refusal } from '@after-hours/protocol';
import type { Result } from '@after-hours/shared';

interface Seat {
    readonly id: string;
    readonly name: string;
    readonly token: string;
    expiresAt: number | null;
    ready: boolean;
}

export interface RosterData {
    ownerId: string | null;
    seats: Seat[];
}

/** Управляет местами и правами в порядке первоначального входа, независимо от сокетов. */
export class Roster {
    public readonly data: RosterData;

    public constructor(data: RosterData = { ownerId: null, seats: [] }) {
        this.data = data;
    }

    public get size(): number {
        return this.data.seats.length;
    }

    public get deadline(): number | null {
        let result: number | null = null;
        for (const seat of this.data.seats) {
            if (seat.expiresAt !== null && (result === null || seat.expiresAt < result)) {
                result = seat.expiresAt;
            }
        }
        return result;
    }

    /** Резервирует одно место в пределах лимита, включая отключённых участников. */
    public join(name: string, session: Session): Result<Session, Refusal> {
        if (this.size >= MAX_PLAYERS) {
            return { success: false, error: 'ROOM_FULL' };
        }
        this.data.seats.push({
            id: session.playerId,
            token: session.token,
            name,
            expiresAt: null,
            ready: false,
        });
        this.elect();
        return { success: true, data: session };
    }

    /** Восстанавливает прежнее место по паре идентификатор и секрет сеанса. */
    public resume(session: Session, now: number): Result<Session, Refusal> {
        this.expire(now);
        const seat: Seat | undefined = this.find(session.playerId);
        if (!seat || seat.token !== session.token) {
            return { success: false, error: 'INVALID_SESSION' };
        }
        seat.expiresAt = null;
        this.elect();
        return { success: true, data: session };
    }

    /** Меняет только флаг отправителя. Повторная команда ничего не переключает. */
    public ready(id: string, ready: boolean): boolean {
        const seat: Seat | undefined = this.find(id);
        if (!seat || seat.expiresAt !== null || seat.ready === ready) {
            return false;
        }
        seat.ready = ready;
        return true;
    }

    /** Отсчитывает срок от первого обрыва, повторное событие его не продлевает. */
    public disconnect(id: string, now: number): void {
        const seat: Seat | undefined = this.find(id);
        if (!seat || seat.expiresAt !== null) {
            return;
        }
        seat.expiresAt = now + RECONNECT_TIMEOUT_MS;
        seat.ready = false;
        this.elect();
    }

    /** При явном выходе освобождает место сразу и отзывает ключ сеанса. */
    public leave(id: string): void {
        this.data.seats = this.data.seats.filter((seat: Seat): boolean => seat.id !== id);
        this.elect();
    }

    /** Удаляет просроченные места даже после перезапуска сервера. */
    public expire(now: number): boolean {
        const before: number = this.size;
        this.data.seats = this.data.seats.filter(
            (seat: Seat): boolean => seat.expiresAt === null || seat.expiresAt > now,
        );
        this.elect();
        return before !== this.size;
    }

    /** Публикует только общие поля, исключая все секреты сеансов. */
    public snapshot(code: string): Lobby {
        const players: Member[] = this.data.seats.map((seat: Seat): Member => ({
            id: seat.id,
            name: seat.name,
            connected: seat.expiresAt === null,
            ready: seat.ready,
        }));
        return { code, players, ownerId: this.data.ownerId, capacity: MAX_PLAYERS };
    }

    private find(id: string): Seat | undefined {
        return this.data.seats.find((seat: Seat): boolean => seat.id === id);
    }

    private elect(): void {
        if (this.data.ownerId && this.find(this.data.ownerId)?.expiresAt === null) {
            return;
        }
        this.data.ownerId =
            this.data.seats.find((seat: Seat): boolean => seat.expiresAt === null)?.id ?? null;
    }
}
