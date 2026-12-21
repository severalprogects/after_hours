import { test, expect } from 'vitest';
import { Roster } from './Roster';
import type { Session } from '@after-hours/protocol';

function add(roster: Roster, id: string): Session {
    const session: Session = { playerId: id, token: 'secret-' + id };
    expect(roster.join('Игрок ' + id, session).success).toBe(true);
    return session;
}
test('Очередь владельцев учитывает порядок входа и только активные места', (): void => {
    const roster: Roster = new Roster();
    const first: Session = add(roster, '1');
    add(roster, '2');
    add(roster, '3');
    expect(roster.data.ownerId).toBe('1');
    roster.disconnect('1', 100);
    expect(roster.data.ownerId).toBe('2');
    expect(roster.resume(first, 500).success).toBe(true);
    expect(roster.data.ownerId).toBe('2');
    roster.leave('2');
    expect(roster.data.ownerId).toBe('1');
    roster.leave('1');
    expect(roster.resume(first, 600).success).toBe(false);
    expect(roster.data.ownerId).toBe('3');
});

test('Возврат через 29 999 мс сохраняет место после восстановления из хранилища', (): void => {
    const original: Roster = new Roster();
    const session: Session = add(original, '1');
    expect(original.ready('1', true)).toBe(true);
    expect(original.ready('1', true)).toBe(false);
    original.disconnect('1', 100);
    const saved: Roster = new Roster(structuredClone(original.data));
    expect(saved.data.ownerId).toBeNull();
    expect(saved.resume({ ...session, token: 'wrong' }, 150).success).toBe(false);
    expect(saved.resume(session, 30099).success).toBe(true);
    expect(saved.snapshot('ROOM01').players).toEqual([
        { id: '1', name: 'Игрок 1', connected: true, ready: false },
    ]);
    expect(saved.deadline).toBeNull();
    expect(saved.data.ownerId).toBe('1');
    expect(JSON.stringify(saved.snapshot('ROOM01'))).not.toContain(session.token);
});

test('Ровно через 30 секунд резерв снимается, повтор обрыва не сдвигает срок', (): void => {
    const roster: Roster = new Roster();
    const first: Session = add(roster, '1');
    for (let index: number = 2; index <= 6; index++) {
        add(roster, String(index));
    }
    roster.disconnect('1', 500);
    roster.disconnect('1', 1500);
    roster.disconnect('2', 2000);
    expect(roster.deadline).toBe(30500);
    expect(roster.join('Гость', { playerId: '7', token: 'secret' })).toEqual({
        success: false,
        error: 'ROOM_FULL',
    });
    expect(roster.resume(first, 30500)).toEqual({ success: false, error: 'INVALID_SESSION' });
    expect(roster.deadline).toBe(32000);
    add(roster, '7');
    expect(roster.size).toBe(6);
    expect(roster.expire(32000)).toBe(true);
    expect(roster.expire(32000)).toBe(false);
    expect(roster.size).toBe(5);
});
