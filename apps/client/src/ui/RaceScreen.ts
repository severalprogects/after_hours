import { NETWORK_HZ } from '@after-hours/game-rules';
import type { Pose, Driver, RaceState } from '@after-hours/shared';
import type { Command } from '@after-hours/protocol';
import type * as Graphics from '../graphics/DriveWorld';
import type { DriveWorld } from '../graphics/DriveWorld';
import { element } from './element';
import { Hud, duration } from './Hud';

type Send = (command: Command) => void;

/** Связывает загрузку, общий отсчёт, управление и итоговый порядок с текущим заездом. */
export class RaceScreen {
    private readonly send: Send;
    private race: RaceState | null = null;
    private world: DriveWorld | null = null;
    private hud: Hud | null = null;
    private animation: number = 0;
    private generation: number = 0;
    private id: string = '';
    private seq: number = 0;
    private nextSend: number = 0;
    private nextPing: number = 0;
    private shift: number = 0;
    private synced: boolean = false;

    public constructor(send: Send) {
        this.send = send;
        element('rematch').onclick = (): void => {
            if (this.race) {
                this.send({ type: 'REMATCH', raceId: this.race.id });
            }
        };
    }

    /** Только новый идентификатор требует загрузки сцены. */
    public show(race: RaceState, id: string, owner: boolean): void {
        this.id = id;
        if (race.finished) {
            this.close();
            this.race = race;
            this.results(race, owner);
            return;
        }
        if (race.id === this.race?.id) {
            this.frame(race, false);
            return;
        }
        this.close();
        this.race = race;
        this.seq = race.drivers.find((d: Driver): boolean => d.id === id)?.seq ?? 0;
        element('game').hidden = false;
        element('menu').inert = true;
        element('hud').hidden = true;
        element('loading').hidden = false;
        element('loading').textContent = 'Загружаем трассу…';
        this.send({ type: 'PING', time: Date.now() });
        void this.load(race, this.generation);
    }

    /** В начале берём время снимка. Затем учитываем половину измеренного RTT. */
    public clock(at: number, sent?: number): void {
        const now: number = Date.now();
        if (sent === undefined) {
            if (!this.synced) {
                this.shift = at - now;
            }
            return;
        }
        const rtt: number = now - sent;
        if (rtt >= 0 && rtt < 1500) {
            this.shift = at + rtt / 2 - now;
            this.synced = true;
            element('ping').textContent = rtt + ' мс';
        }
    }

    /** Поздние снимки предыдущего заезда пропускаются. */
    public frame(race: RaceState, correct: boolean): void {
        if (this.race?.id !== race.id || this.race.finished) {
            return;
        }
        this.race = race;
        this.world?.apply(race, correct);
    }

    /** Прекращает отрисовку и отменяет результаты асинхронной загрузки. */
    public close(): void {
        this.generation++;
        cancelAnimationFrame(this.animation);
        this.world?.dispose();
        this.world = null;
        this.hud = null;
        this.race = null;
        element('results').hidden = true;
        element('game').hidden = true;
        element('menu').inert = false;
        element('hud').hidden = true;
        element('loading').hidden = true;
    }

    private async load(race: RaceState, version: number): Promise<void> {
        try {
            const module: typeof Graphics = await import('../graphics/DriveWorld');
            if (version !== this.generation) {
                return;
            }
            const world: DriveWorld = await module.DriveWorld.load({
                race,
                id: this.id,
                canvas: element('scene'),
            });
            if (version !== this.generation) {
                world.dispose();
                return;
            }
            this.begin(world, race);
        } catch (error: unknown) {
            if (version !== this.generation) {
                return;
            }
            element('loading').textContent =
                'Не удалось открыть 3D-сцену. Проверь поддержку WebGL.';
            element('loading').dataset.reason = error instanceof Error ? error.name : 'LOAD_FAILED';
            this.send({ type: 'CANCEL', raceId: race.id });
        }
    }
    private begin(world: DriveWorld, race: RaceState): void {
        this.world = world;
        this.hud = new Hud(race);
        this.hud.id = this.id;
        element('loading').hidden = true;
        element('hud').hidden = false;
        this.send({ type: 'LOADED', raceId: race.id });
        this.loop();
    }

    private loop(): void {
        const race: RaceState | null = this.race;
        if (!race || !this.world || !this.hud) {
            return;
        }
        const now: number = Date.now() + this.shift;
        const driver: Driver | undefined = race.drivers.find(
            (d: Driver): boolean => d.id === this.id,
        );
        const running: boolean =
            race.startAt !== null && now >= race.startAt && driver?.finishMs === null;
        const pose: Pose = this.world.render(running);
        if (running && now >= this.nextSend) {
            this.send({ type: 'MOVE', raceId: race.id, seq: ++this.seq, pose });
            this.nextSend = now + 1000 / NETWORK_HZ - 2;
        }
        if (now >= this.nextPing) {
            this.send({ type: 'PING', time: Date.now() });
            this.nextPing = now + 4000;
        }
        this.hud.draw(race, pose, now);
        this.animation = requestAnimationFrame((): void => this.loop());
    }

    private results(race: RaceState, owner: boolean): void {
        element('game').hidden = false;
        element('menu').inert = true;
        element('results').hidden = false;
        element('rematch').hidden = !owner;
        element('await-owner').hidden = owner;
        element('standings').replaceChildren(
            ...race.drivers.map((d: Driver, i: number): HTMLElement => {
                const li: HTMLElement = document.createElement('li');
                li.textContent = i + 1 + '. ' + d.name + (d.id === this.id ? ' · ты' : '');
                const time: HTMLElement = document.createElement('span');
                time.textContent = d.finishMs === null ? 'DNF' : duration(d.finishMs);
                li.append(time);
                return li;
            }),
        );
    }
}
