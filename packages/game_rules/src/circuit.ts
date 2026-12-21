import type { Point, Pose, TrackId, CarId } from '@after-hours/shared';

export const TRACK_HALF_WIDTH: number = 10;
export const GATES: number = 12;
export const LAPS: number = 2;
export const TRACKS: Record<TrackId, string> = { pier: 'Ночной причал', bay: 'Залив' };
export const CARS: Record<CarId, string> = { pulse: 'Pulse GT', vector: 'Vector R' };

/** Координаты испытательной трассы, общий источник для дороги, мини-карты и ворот. */
export function point(track: TrackId, turn: number): Point {
    const angle: number = turn * 2 * Math.PI;
    const sin: number = Math.sin(angle);
    const cos: number = Math.cos(angle);
    if (track === 'bay') {
        return { x: 116 * (1 - cos) + 52 * sin ** 3, z: 155 * sin };
    }
    return { x: 85 * (1 - cos), z: 137 * sin };
}

/** Вычисляет положение относительно центральной линии и касательную. */
export function lane(track: TrackId, turn: number, offset: number = 0): Pose {
    const center: Point = point(track, turn);
    const before: Point = point(track, turn - 0.0001);
    const after: Point = point(track, turn + 0.0001);
    const yaw: number = Math.atan2(after.x - before.x, after.z - before.z);
    return {
        x: center.x + offset * Math.cos(yaw),
        z: center.z - offset * Math.sin(yaw),
        yaw,
        speed: 0,
    };
}

/** Ставит машины перед линией финиша в три ряда. */
export function grid(slot: number): Pose {
    return { x: slot % 2 === 0 ? -3 : 3, z: -4 - 7 * Math.floor(slot / 2), yaw: 0, speed: 0 };
}

/** Сечение ворот отрезком движения в правильном направлении, с учётом ширины. */
export function crossed(previous: Point, current: Point, gate: Pose): boolean {
    const sin: number = Math.sin(gate.yaw);
    const cos: number = Math.cos(gate.yaw);
    const before: number = (previous.x - gate.x) * sin + (previous.z - gate.z) * cos;
    const after: number = (current.x - gate.x) * sin + (current.z - gate.z) * cos;
    if (before >= 0 || after < 0) {
        return false;
    }
    const part: number = -before / (after - before);
    const x: number = previous.x + (current.x - previous.x) * part - gate.x;
    const z: number = previous.z + (current.z - previous.z) * part - gate.z;
    return Math.abs(x * cos - z * sin) <= TRACK_HALF_WIDTH;
}

/** Ограничивает область движения коридором, совпадающим с дорожной лентой. */
export function onRoad(track: TrackId, position: Point): boolean {
    const radius: number = TRACK_HALF_WIDTH + 0.5;
    return paths[track].some(
        (p: Point): boolean => (position.x - p.x) ** 2 + (position.z - p.z) ** 2 <= radius * radius,
    );
}
function samples(track: TrackId): Point[] {
    return Array.from({ length: 512 }, (_: unknown, i: number): Point => point(track, i / 512));
}
const paths: Record<TrackId, Point[]> = { pier: samples('pier'), bay: samples('bay') };
