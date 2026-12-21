import type { Result } from '@after-hours/shared';
import {
    type Command,
    type EventData,
    type Refusal,
    commandSchema,
    eventSchema,
    envelopeSchema,
    LOBBY_VERSION,
} from './lobby';
import type { z } from 'zod';

function decode<T>(raw: unknown, schema: z.ZodType<T>): Result<T, Refusal> {
    if (typeof raw !== 'string' || raw.length > 8192) {
        return { success: false, error: 'INVALID_MESSAGE' };
    }
    let payload: unknown;
    try {
        payload = JSON.parse(raw);
    } catch (error: unknown) {
        if (error instanceof SyntaxError) {
            return { success: false, error: 'INVALID_MESSAGE' };
        }
        throw error;
    }
    const packet: z.ZodSafeParseResult<{ version: number; data: unknown }> =
        envelopeSchema.safeParse(payload);
    if (!packet.success) {
        return { success: false, error: 'INVALID_MESSAGE' };
    }
    if (packet.data.version !== LOBBY_VERSION) {
        return { success: false, error: 'VERSION_MISMATCH' };
    }
    const result: z.ZodSafeParseResult<T> = schema.safeParse(packet.data.data);
    return result.success
        ? { success: true, data: result.data }
        : { success: false, error: 'INVALID_MESSAGE' };
}

/** Принимает только команды клиента. */
export function decodeCommand(raw: unknown): Result<Command, Refusal> {
    return decode(raw, commandSchema);
}
/** Проверяет событие сервера до изменения состояния страницы. */
export function decodeEvent(raw: unknown): Result<EventData, Refusal> {
    return decode(raw, eventSchema);
}
