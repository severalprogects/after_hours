import { expect, test } from 'vitest';
import { roomCodeSchema, decodeEvent, encode } from './index';

test('Код содержит шесть заглавных латинских букв или цифр', (): void => {
    expect(roomCodeSchema.parse('ABC123')).toBe('ABC123');
    for (const code of ['ABC12', 'ABC1234', 'abc123', 'АВС123', 'ABC/12', 'ABC123 ']) {
        expect(roomCodeSchema.safeParse(code).success).toBe(false);
    }
});

test('Повреждённые и несовместимые снимки отклоняются', (): void => {
    const packet: string = encode({ type: 'ERROR', reason: 'ROOM_FULL' });
    expect(decodeEvent(packet).success).toBe(true);
    expect(decodeEvent(JSON.stringify({ version: 1, data: {} }))).toEqual({
        success: false,
        error: 'VERSION_MISMATCH',
    });
    for (const invalid of [
        '{',
        '',
        JSON.stringify({ version: 2, data: { type: 'ROOM_STATE' } }),
        true,
        'x'.repeat(8193),
    ]) {
        expect(decodeEvent(invalid)).toEqual({ success: false, error: 'INVALID_MESSAGE' });
    }
});
