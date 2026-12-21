import { expect, test } from 'vitest';
import type { Member } from '@after-hours/protocol';
import { readiness } from './readiness';

test('Полная комната показывает число готовых вместо приглашения', (): void => {
    const players: Member[] = Array.from({ length: 6 }, (_: unknown, index: number): Member => ({
        id: String(index),
        name: 'Пилот',
        connected: true,
        ready: index < 4,
    }));
    expect(readiness(players)).toBe('Готовы 4 из 6.');
    expect(readiness(players.slice(0, 4))).toBe('Все участники готовы.');
    expect(readiness(players.slice(5))).toContain('Пригласи');
});
