import { test, expect } from 'vitest';
import type { Pose, TrackId, Driver } from '@after-hours/shared';
import { Heat, prepareHeat, type Starter, type Frame } from './Heat';
import { crossed, lane, GATES, LAPS } from './circuit';

const driver: Starter = { name: 'Тест', id: 'a', car: 'pulse' };
const rival: Starter = { name: 'Друг', id: 'b', car: 'vector' };
function frame(seq: number, pose: Pose): Frame {
    return { raceId: 'run', seq, pose };
}
function drive(heat: Heat, id: string, delay: number): number {
    const steps: number = 256 * LAPS;
    for (let i: number = 0; i <= steps; i++) {
        const now: number = 3000 + delay + i * 110;
        const pose: Pose = lane(heat.race.track, (i + 0.1) / 256);
        const result: string = heat.move(id, frame(i + 1, pose), now);
        expect(['moved', 'gate']).toContain(result);
    }
    return 3000 + delay + steps * 110;
}

test('Старт назначается после последней загрузки. Повторы и ранние пакеты игнорируются', (): void => {
    const heat: Heat = new Heat(prepareHeat('run', [driver, rival], 'pier'));
    heat.loaded('a', 0);
    expect(heat.race.startAt).toBeNull();
    heat.loaded('b', 100);
    heat.loaded('b', 200);
    expect(heat.race.startAt).toBe(3100);
    const first: Frame = frame(1, lane('pier', 0));
    expect(heat.move('a', first, 3099)).toBe('ignored');
    expect(heat.move('a', first, 3100)).toBe('moved');
    expect(heat.move('a', first, 3101)).toBe('ignored');
    expect(heat.move('a', frame(2, lane('pier', 0.25)), 3102)).toBe('invalid');
    expect(heat.move('a', { ...first, raceId: 'old', seq: 2 }, 3103)).toBe('ignored');
    expect(heat.race.drivers[0]?.gate).toBe(0);
});

test('Ворота принимают только прямое пересечение в пределах ширины дороги', (): void => {
    const gate: Pose = lane('pier', 0);
    expect(crossed({ x: 0, z: -1 }, { x: 0, z: 1 }, gate)).toBe(true);
    expect(crossed({ x: 0, z: 1 }, { x: 0, z: -1 }, gate)).toBe(false);
    expect(crossed({ x: 11, z: -1 }, { x: 11, z: 1 }, gate)).toBe(false);
    expect(crossed({ x: 0, z: 0 }, { x: 0, z: 1 }, gate)).toBe(false);
});
test.each<TrackId>(['pier', 'bay'])(
    'Тренировка на %s заканчивается на последнем круге',
    (track: TrackId): void => {
        const heat: Heat = new Heat(prepareHeat('run', [driver], track));
        heat.loaded('a', 0);
        drive(heat, 'a', 0);
        expect(heat.race.drivers[0]?.gate).toBe(GATES * LAPS);
        expect(heat.race.finished).toBe(true);
    },
);

test('Повтор не продлевает срок, а по истечении 30 секунд соперник получает DNF', (): void => {
    const heat: Heat = new Heat(prepareHeat('run', [driver, rival], 'pier'));
    heat.loaded('a', 0);
    heat.loaded('b', 0);
    const now: number = drive(heat, 'a', 0);
    heat.move('a', frame(990, lane('pier', 0)), now + 5000);
    expect(heat.race.deadline).toBe(now + 30000);
    const restored: Heat = new Heat(structuredClone(heat.data));
    expect(restored.tick(now + 29999)).toBe(false);
    expect(restored.tick(now + 30000)).toBe(true);
    expect(restored.tick(now + 30001)).toBe(false);
    expect(restored.race.drivers[1]?.finishMs).toBeNull();
});

test('Два участника финишируют до истечения таймера, результат упорядочен', (): void => {
    const heat: Heat = new Heat(prepareHeat('run', [driver, rival], 'pier'));
    heat.loaded('a', 0);
    heat.loaded('b', 0);
    for (let i: number = 0; i <= 256 * LAPS; i++) {
        const pose: Pose = lane('pier', (i + 0.1) / 256);
        heat.move('b', frame(i + 1, pose), 3000 + i * 120);
        heat.move('a', frame(i + 1, pose), 3040 + i * 120);
    }
    expect(heat.race.finished).toBe(true);
    expect(heat.race.drivers.map((item: Driver): string => item.id)).toEqual(['b', 'a']);
});

function lastStraight(): Heat {
    const heat: Heat = new Heat(prepareHeat('run', [driver, rival], 'pier'));
    heat.loaded('a', 0);
    heat.loaded('b', 0);
    for (const car of heat.race.drivers) {
        Object.assign(car, lane('pier', 0.999), { gate: GATES * LAPS - 1 });
    }
    return heat;
}

test('При равном времени финиша сохраняется порядок стартовой решётки', (): void => {
    const heat: Heat = lastStraight();
    const finish: Frame = frame(1, lane('pier', 0.001));
    heat.move('b', finish, 61000);
    heat.move('a', finish, 61000);
    expect(heat.race.finished).toBe(true);
    expect(
        heat.race.drivers.map((car: Driver): [string, number | null] => [car.id, car.finishMs]),
    ).toEqual([
        ['a', 58000],
        ['b', 58000],
    ]);
});

test.each([
    { delay: 29999, result: 87999 },
    { delay: 30000, result: null },
])(
    'Пересечение финиша спустя $delay мс после лидера',
    ({ delay, result }: { delay: number; result: number | null }): void => {
        const heat: Heat = lastStraight();
        const finish: Frame = frame(1, lane('pier', 0.001));
        heat.move('a', finish, 61000);
        heat.move('b', finish, 61000 + delay);
        expect(heat.race.finished).toBe(true);
        expect(heat.race.drivers[1]?.finishMs).toBe(result);
    },
);
