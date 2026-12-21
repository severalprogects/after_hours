/** Положение в метрах в горизонтальной плоскости сцены. */
export interface Point {
    x: number;
    z: number;
}
export type CarId = 'pulse' | 'vector';
export type TrackId = 'pier' | 'bay';
/** Направление движения задаётся углом от оси Z в радианах. */
export interface Pose extends Point {
    yaw: number;
    speed: number;
}
/** Снимок машины. Номер возрастает в рамках заезда. */
export interface Driver extends Pose {
    id: string;
    name: string;
    car: CarId;
    seq: number;
    gate: number;
    finishMs: number | null;
    retired: boolean;
}
/** Единственное состояние заезда для участников и вернувшихся игроков. */
export interface RaceState {
    id: string;
    track: TrackId;
    laps: number;
    drivers: Driver[];
    startAt: number | null;
    deadline: number | null;
    finished: boolean;
}
