import { z } from 'zod';
import type { Driver, Pose, RaceState, CarId, TrackId } from '@after-hours/shared';

/** Настройки текущей комнаты и активный заезд. */
export interface Match {
    track: TrackId;
    choices: Record<string, CarId>;
    race: RaceState | null;
}
export type RaceCommand =
    | { type: 'SELECT_CAR'; car: CarId }
    | { type: 'SELECT_TRACK'; track: TrackId }
    | { type: 'START' }
    | { type: 'LOADED'; raceId: string }
    | { type: 'CANCEL'; raceId: string }
    | { type: 'REMATCH'; raceId: string }
    | { type: 'PING'; time: number }
    | { type: 'MOVE'; raceId: string; seq: number; pose: Pose };

const track: z.ZodType<TrackId> = z.enum(['pier', 'bay']);
const car: z.ZodType<CarId> = z.enum(['pulse', 'vector']);
const coordinates: Record<keyof Pose, z.ZodNumber> = {
    x: z.number().finite(),
    z: z.number().finite(),
    yaw: z.number().finite(),
    speed: z.number().finite(),
};
const driver: z.ZodType<Driver> = z.strictObject({
    ...coordinates,
    id: z.uuid(),
    name: z.string().max(20),
    car,
    seq: z.int().nonnegative(),
    gate: z.int().nonnegative(),
    finishMs: z.int().nonnegative().nullable(),
    retired: z.boolean(),
});
export const raceSchema: z.ZodType<RaceState> = z.strictObject({
    id: z.uuid(),
    track,
    laps: z.int().positive(),
    drivers: z.array(driver).min(1).max(6),
    startAt: z.int().nullable(),
    deadline: z.int().nullable(),
    finished: z.boolean(),
});
export const matchSchema: z.ZodType<Match> = z.strictObject({
    track,
    choices: z.record(z.uuid(), car),
    race: raceSchema.nullable(),
});
export const racingCommands: z.ZodType<RaceCommand> = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('SELECT_CAR'), car }),
    z.strictObject({ type: z.literal('SELECT_TRACK'), track }),
    z.strictObject({ type: z.literal('START') }),
    z.strictObject({ type: z.literal('LOADED'), raceId: z.uuid() }),
    z.strictObject({ type: z.literal('CANCEL'), raceId: z.uuid() }),
    z.strictObject({ type: z.literal('REMATCH'), raceId: z.uuid() }),
    z.strictObject({ type: z.literal('PING'), time: z.int() }),
    z.strictObject({
        type: z.literal('MOVE'),
        raceId: z.uuid(),
        seq: z.int().positive(),
        pose: z.strictObject(coordinates),
    }),
]);
