import { Heat, prepareHeat, type HeatData, type Starter } from '@after-hours/game-rules';
import type { Match, RaceCommand } from '@after-hours/protocol';
import type { TrackId, CarId, Driver } from '@after-hours/shared';
import type { Roster } from '../players/Roster';

export interface SavedRace {
    track: TrackId;
    choices: Record<string, CarId>;
    heat: HeatData | null;
}

/** Переводит готовый состав в заезд и сохраняет выбор для реванша. */
export class RaceControl {
    public heat: Heat | null;
    private readonly roster: Roster;
    private readonly choices: Record<string, CarId>;
    private track: TrackId;

    public constructor(roster: Roster, saved?: SavedRace) {
        this.roster = roster;
        this.track = saved?.track ?? 'pier';
        this.choices = saved?.choices ?? {};
        this.heat = saved?.heat ? new Heat(saved.heat) : null;
    }

    public get deadline(): number | null {
        if (!this.heat || this.heat.race.finished) {
            return null;
        }
        return this.heat.race.startAt === null
            ? this.heat.data.loadingUntil
            : this.heat.race.deadline;
    }

    /** Общий снимок не включает служебные данные о загрузке. */
    public view(): Match {
        return { track: this.track, choices: this.choices, race: this.heat?.race ?? null };
    }

    /** Возвращает состояние для редких записей при смене этапа и прохождении ворот. */
    public save(): SavedRace {
        return { track: this.track, choices: this.choices, heat: this.heat?.data ?? null };
    }

    /** Обрабатывает команды от проверенного места. */
    public command(id: string, command: RaceCommand): boolean {
        if (this.heat) {
            return this.inRace(id, command);
        }
        const owner: boolean = this.roster.data.ownerId === id;
        if (command.type === 'START' && owner) {
            return this.start();
        }
        if (command.type === 'SELECT_TRACK' && owner && this.track !== command.track) {
            this.track = command.track;
            this.reset();
            return true;
        }
        if (command.type === 'SELECT_CAR' && (this.choices[id] ?? 'pulse') !== command.car) {
            this.choices[id] = command.car;
            this.roster.ready(id, false);
            return true;
        }
        return false;
    }

    /** Исключает выбывших без потери порядка финиша. */
    public reconcile(now: number): void {
        const ids: Set<string> = new Set(
            this.roster.data.seats.map((seat: { id: string }): string => seat.id),
        );
        for (const id of Object.keys(this.choices)) {
            if (!ids.has(id)) {
                delete this.choices[id];
            }
        }
        if (!this.heat) {
            return;
        }
        if (!ids.size) {
            this.reset();
            return;
        }
        const missing: Driver[] = this.heat.race.drivers.filter(
            (driver: Driver): boolean => !ids.has(driver.id),
        );
        if (missing.length && this.heat.race.startAt === null) {
            this.reset();
            return;
        }
        for (const driver of missing) {
            this.heat.retire(driver.id, now);
        }
    }

    /** Не оставляет комнату навсегда в загрузке после сбоя. */
    public tick(now: number): boolean {
        if (!this.heat || this.deadline === null || now < this.deadline) {
            return false;
        }
        if (this.heat.race.startAt === null) {
            this.reset();
            return true;
        }
        return this.heat.tick(now);
    }

    private inRace(id: string, command: RaceCommand): boolean {
        if (!this.heat || !('raceId' in command) || command.raceId !== this.heat.race.id) {
            return false;
        }
        if (command.type === 'LOADED') {
            return this.heat.loaded(id, Date.now());
        }
        const rematch: boolean =
            command.type === 'REMATCH' &&
            this.heat.race.finished &&
            this.roster.data.ownerId === id;
        const cancel: boolean = command.type === 'CANCEL' && this.heat.race.startAt === null;
        if (!rematch && !cancel) {
            return false;
        }
        this.reset();
        return true;
    }

    private reset(): void {
        this.heat = null;
        for (const seat of this.roster.data.seats) {
            seat.ready = false;
        }
    }

    private start(): boolean {
        const starters: Starter[] = [];
        for (const seat of this.roster.data.seats) {
            if (!seat.ready || seat.expiresAt !== null) {
                return false;
            }
            starters.push({ id: seat.id, name: seat.name, car: this.choices[seat.id] ?? 'pulse' });
        }
        if (starters.length === 0) {
            return false;
        }
        const data: HeatData = prepareHeat(crypto.randomUUID(), starters, this.track);
        data.loadingUntil = Date.now() + 45000;
        this.heat = new Heat(data);
        return true;
    }
}
