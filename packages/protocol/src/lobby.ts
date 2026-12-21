import { z } from 'zod';
import { racingCommands, raceSchema, matchSchema, type Match, type RaceCommand } from './racing';
import type { RaceState } from '@after-hours/shared';

export const LOBBY_VERSION: number = 3;
export const playerNameSchema: z.ZodString = z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[\p{L}\p{N} _.\-]+$/u);

/** Идентификатор виден комнате. Ключ отправляется только владельцу сеанса. */
export interface Session {
    readonly playerId: string;
    readonly token: string;
}
/** Открытые сведения об одном игроке для общего снимка. */
export interface Member {
    readonly id: string;
    readonly name: string;
    readonly connected: boolean;
    readonly ready: boolean;
}
/** Места с обрывом связи остаются занятыми до истечения срока возврата. */
export interface Lobby {
    readonly code: string;
    readonly ownerId: string | null;
    readonly players: readonly Member[];
    readonly capacity: number;
}
export type Refusal =
    | 'RACE_BUSY'
    | 'ROOM_NOT_FOUND'
    | 'ROOM_FULL'
    | 'INVALID_SESSION'
    | 'INVALID_MESSAGE'
    | 'VERSION_MISMATCH'
    | 'SESSION_REPLACED'
    | 'TIMEOUT';
export type Command =
    | RaceCommand
    | { type: 'JOIN'; name: string }
    | { type: 'RESUME'; session: Session }
    | { type: 'PLAYER_READY'; ready: boolean }
    | { type: 'LEAVE' };
export type EventData =
    | { type: 'SESSION'; session: Session; code: string }
    | { type: 'ROOM_STATE'; room: Lobby; game: Match; at: number }
    | { type: 'FRAME'; race: RaceState; at: number; correct: boolean }
    | { type: 'PONG'; time: number; at: number }
    | { type: 'ERROR'; reason: Refusal };

const sessionSchema: z.ZodType<Session> = z.strictObject({ playerId: z.uuid(), token: z.uuid() });
export const roomCodeSchema: z.ZodString = z.string().regex(/^[A-Z0-9]{6}$/u);
const memberSchema: z.ZodType<Member> = z.strictObject({
    id: z.uuid(),
    name: playerNameSchema,
    connected: z.boolean(),
    ready: z.boolean(),
});
const lobbySchema: z.ZodType<Lobby> = z
    .strictObject({
        code: roomCodeSchema,
        ownerId: z.uuid().nullable(),
        players: z.array(memberSchema),
        capacity: z.int().positive(),
    })
    .refine((room: Lobby): boolean => {
        const ids: Set<string> = new Set(room.players.map((player: Member): string => player.id));
        return (
            room.players.length <= room.capacity &&
            ids.size === room.players.length &&
            (room.ownerId === null
                ? !room.players.some((player: Member): boolean => player.connected)
                : room.players.some(
                      (player: Member): boolean => player.id === room.ownerId && player.connected,
                  ))
        );
    });

export const commandSchema: z.ZodType<Command> = z.union([
    racingCommands,
    z.strictObject({ type: z.literal('JOIN'), name: playerNameSchema }),
    z.strictObject({ type: z.literal('RESUME'), session: sessionSchema }),
    z.strictObject({ type: z.literal('PLAYER_READY'), ready: z.boolean() }),
    z.strictObject({ type: z.literal('LEAVE') }),
]);
export const eventSchema: z.ZodType<EventData> = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('SESSION'), code: roomCodeSchema, session: sessionSchema }),
    z.strictObject({
        type: z.literal('ROOM_STATE'),
        room: lobbySchema,
        game: matchSchema,
        at: z.int(),
    }),
    z.strictObject({
        type: z.literal('FRAME'),
        race: raceSchema,
        at: z.int(),
        correct: z.boolean(),
    }),
    z.strictObject({ type: z.literal('PONG'), time: z.int(), at: z.int() }),
    z.strictObject({
        type: z.literal('ERROR'),
        reason: z.enum([
            'RACE_BUSY',
            'ROOM_NOT_FOUND',
            'ROOM_FULL',
            'INVALID_SESSION',
            'INVALID_MESSAGE',
            'VERSION_MISMATCH',
            'SESSION_REPLACED',
            'TIMEOUT',
        ]),
    }),
]);

/** Проверяет версию отдельно, чтобы устаревшему клиенту можно было подсказать обновление. */
export const envelopeSchema: z.ZodType<{ version: number; data: unknown }> = z.strictObject({
    version: z.int(),
    data: z.unknown(),
});

/** Формирует версионированный пакет для одного соединения. */
export function encode(data: Command | EventData): string {
    return JSON.stringify({ version: LOBBY_VERSION, data });
}
