import type { Driver, Pose, TrackId, RaceState, CarId } from '@after-hours/shared';
import { crossed, GATES, grid, lane, LAPS, onRoad } from './circuit';
import { FINISH_TIMEOUT_MS } from './timing';

/** Зафиксированный выбор игрока перед загрузкой. */
export interface Starter {
    readonly id: string;
    readonly name: string;
    readonly car: CarId;
}
/** Сохраняемая часть заезда без оперативных ограничителей движения. */
export interface HeatData {
    race: RaceState;
    loaded: string[];
    loadingUntil: number;
}
interface Budget {
    at: number;
    meters: number;
}
/** Нумерованный снимок игрока. */
export interface Frame {
    raceId: string;
    seq: number;
    pose: Pose;
}
export type MoveResult = 'ignored' | 'invalid' | 'moved' | 'gate';

/** Формирует фиксированный состав на время загрузки и заезда. */
export function prepareHeat(id: string, players: readonly Starter[], track: TrackId): HeatData {
    const drivers: Driver[] = players.map((player: Starter, index: number): Driver => ({
        ...grid(index),
        id: player.id,
        name: player.name,
        car: player.car,
        seq: 0,
        gate: 0,
        finishMs: null,
        retired: false,
    }));
    return {
        race: { id, drivers, track, laps: LAPS, startAt: null, deadline: null, finished: false },
        loaded: [],
        loadingUntil: 0,
    };
}

/** Управляет временем и результатами одного заезда по часам сервера. */
export class Heat {
    public readonly data: HeatData;
    private readonly budgets: Map<string, Budget> = new Map();

    public constructor(data: HeatData) {
        this.data = data;
    }

    public get race(): RaceState {
        return this.data.race;
    }

    /** Назначает общий старт единожды после загрузки последним игроком. */
    public loaded(id: string, now: number): boolean {
        if (this.race.startAt !== null || this.data.loaded.includes(id) || !this.find(id)) {
            return false;
        }
        this.data.loaded.push(id);
        if (this.data.loaded.length === this.race.drivers.length) {
            this.race.startAt = now + 3000;
        }
        return true;
    }

    /** Принимает только новое и физически правдоподобное движение текущего заезда. */
    public move(id: string, frame: Frame, now: number): MoveResult {
        const driver: Driver | undefined = this.find(id);
        if (!driver || !this.active(driver, frame)) {
            return 'ignored';
        }
        if (this.race.startAt === null || now < this.race.startAt) {
            return 'ignored';
        }
        if (this.tick(now)) {
            return 'gate';
        }
        if (!this.permitted(driver, frame.pose, now)) {
            return 'invalid';
        }
        const gate: Pose = lane(this.race.track, (driver.gate + 1) / GATES);
        const passed: boolean = crossed(driver, frame.pose, gate);
        Object.assign(driver, frame.pose, { seq: frame.seq });
        if (!passed) {
            return 'moved';
        }
        driver.gate++;
        if (driver.gate === this.race.laps * GATES) {
            driver.finishMs = now - this.race.startAt;
            this.race.deadline ??= now + FINISH_TIMEOUT_MS;
            this.tick(now);
        }
        return 'gate';
    }

    /** Ушедший участник остаётся в результатах. Финиш сохраняется. */
    public retire(id: string, now: number): void {
        const driver: Driver | undefined = this.find(id);
        if (driver && driver.finishMs === null) {
            driver.retired = true;
        }
        this.tick(now);
    }

    /** Второй вызов после появления результатов ничего не меняет. */
    public tick(now: number): boolean {
        if (this.race.finished) {
            return false;
        }
        const expired: boolean = this.race.deadline !== null && now >= this.race.deadline;
        if (
            !expired &&
            this.race.drivers.some(
                (driver: Driver): boolean => driver.finishMs === null && !driver.retired,
            )
        ) {
            return false;
        }
        this.race.finished = true;
        this.race.drivers.sort(
            (a: Driver, b: Driver): number => (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity),
        );
        return true;
    }

    private active(driver: Driver, frame: Frame): boolean {
        return (
            !driver.retired &&
            driver.finishMs === null &&
            !this.race.finished &&
            frame.raceId === this.race.id &&
            frame.seq > driver.seq
        );
    }

    private find(id: string): Driver | undefined {
        return this.race.drivers.find((driver: Driver): boolean => driver.id === id);
    }

    private permitted(driver: Driver, pose: Pose, now: number): boolean {
        if (Math.abs(pose.speed) > 65 || !onRoad(this.race.track, pose)) {
            return false;
        }
        const last: Budget = this.budgets.get(driver.id) ?? { at: now, meters: 9 };
        const available: number = Math.min(22, last.meters + Math.max(0, now - last.at) * 0.065);
        const distance: number = Math.hypot(pose.x - driver.x, pose.z - driver.z);
        if (distance > available) {
            return false;
        }
        this.budgets.set(driver.id, { at: now, meters: available - distance });
        return true;
    }
}
