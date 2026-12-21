import { test, expect } from 'vitest';
import { interpolate } from './interpolate';
import type { Pose } from '@after-hours/shared';
test('Поворот проходит через шов углов без оборота вокруг машины', (): void => {
    const from: Pose = { x: 1, z: 1, yaw: Math.PI - 0.1, speed: 20 };
    const to: Pose = { x: 11, z: 5, yaw: -Math.PI + 0.1, speed: 30 };
    expect(interpolate(from, to, 0.5).yaw).toBeCloseTo(Math.PI);
    expect(interpolate(from, to, 0.5).x).toBe(6);
    expect(interpolate(from, to, 5).z).toBe(5);
});
