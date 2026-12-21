import { expect, test } from 'vitest';
import { roomCodeSchema, roomStatusSchema, type RoomStatus } from './index';

test('Код содержит шесть заглавных латинских букв или цифр', (): void => {
    expect(roomCodeSchema.parse('ABC123')).toBe('ABC123');
    for (const code of ['ABC12', 'ABC1234', 'abc123', 'АВС123', 'ABC/12', 'ABC123 ']) {
        expect(roomCodeSchema.safeParse(code).success).toBe(false);
    }
});

test('Повреждённые и несовместимые снимки отклоняются', (): void => {
    const status: RoomStatus = { version: 1, code: 'ABC123', count: 1, capacity: 6 };
    expect(roomStatusSchema.parse(status)).toEqual(status);
    for (const change of [
        { version: 2 },
        { count: 0 },
        { count: 7 },
        { count: 2.5 },
        { extra: true },
        { code: '' },
    ]) {
        expect(roomStatusSchema.safeParse({ ...status, ...change }).success).toBe(false);
    }
});
