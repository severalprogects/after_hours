import { point, GATES } from '@after-hours/game-rules';
import type { Driver, Point, Pose, RaceState } from '@after-hours/shared';
import { element } from './element';

/** Время заезда в формате минуты, секунды и тысячные доли секунды. */
export function duration(ms: number): string {
    return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
}

/** Обновляет приборы по снимку текущего заезда. */
export class Hud {
    private readonly context: CanvasRenderingContext2D;
    private readonly path: Path2D = new Path2D();
    private readonly offset: number;
    private nextMap: number = 0;

    public constructor(race: RaceState) {
        const context: CanvasRenderingContext2D | null =
            element<HTMLCanvasElement>('map').getContext('2d');
        if (!context) {
            throw new Error('Не удалось построить мини-карту.');
        }
        this.context = context;
        this.offset = race.track === 'pier' ? 85 : 116;
        for (let i: number = 0; i < 144; i++) {
            const p: Point = point(race.track, i / 144);
            this.path.lineTo(160 + (p.x - this.offset) * 0.78, 160 - p.z * 0.78);
        }
        this.path.closePath();
    }

    /** Время старта и окончания рассчитывается относительно часов комнаты. */
    public draw(race: RaceState, pose: Pose, now: number): void {
        const self: Driver | undefined = race.drivers.find(
            (driver: Driver): boolean => driver.id === this.id,
        );
        if (!self) {
            return;
        }
        element('speed').textContent = String(Math.round(Math.abs(pose.speed) * 3.6));
        element('lap').textContent =
            Math.min(race.laps, 1 + Math.floor(self.gate / GATES)) + ' / ' + race.laps;
        const elapsed: number = race.startAt === null ? 0 : now - race.startAt;
        element('timer').textContent = duration(self.finishMs ?? Math.max(0, elapsed));
        element('countdown').textContent = this.message(race, elapsed, self);
        element('remaining').textContent = race.deadline
            ? 'До финиша ' + Math.max(0, Math.ceil((race.deadline - now) / 1000)) + ' с'
            : '';
        const ahead: number = race.drivers.filter((other: Driver): boolean =>
            this.ahead(other, self, race),
        ).length;
        element('rank').textContent = ahead + 1 + ' / ' + race.drivers.length;
        if (now >= this.nextMap) {
            this.map(race, pose);
            this.nextMap = now + 100;
        }
    }

    public id: string = '';

    private ahead(other: Driver, self: Driver, race: RaceState): boolean {
        if (other.id === self.id || other.retired) {
            return false;
        }
        if (other.finishMs !== null) {
            return self.finishMs === null || other.finishMs < self.finishMs;
        }
        if (other.gate !== self.gate) {
            return other.gate > self.gate;
        }
        const gate: Point = point(race.track, (self.gate + 1) / GATES);
        return (
            Math.hypot(other.x - gate.x, other.z - gate.z) <
            Math.hypot(self.x - gate.x, self.z - gate.z)
        );
    }

    private message(race: RaceState, elapsed: number, self: Driver): string {
        if (race.startAt === null) {
            return 'Ждём игроков';
        }
        if (elapsed < 0) {
            return String(Math.ceil(-elapsed / 1000));
        }
        if (self.finishMs !== null) {
            return 'Финиш';
        }
        return elapsed < 900 ? 'Старт' : '';
    }

    private map(race: RaceState, pose: Pose): void {
        const ctx: CanvasRenderingContext2D = this.context;
        ctx.clearRect(0, 0, 320, 320);
        ctx.strokeStyle = '#adb4d7';
        ctx.lineWidth = 8;
        ctx.stroke(this.path);
        for (const driver of race.drivers) {
            const self: boolean = driver.id === this.id;
            const p: Point = self ? pose : driver;
            ctx.fillStyle = self ? '#ff7458' : '#fff';
            ctx.beginPath();
            ctx.arc(
                160 + (p.x - this.offset) * 0.78,
                160 - p.z * 0.78,
                self ? 14 : 10,
                0,
                Math.PI * 2,
            );
            ctx.fill();
        }
    }
}
