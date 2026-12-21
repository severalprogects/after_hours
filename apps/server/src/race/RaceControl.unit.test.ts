import { expect, test } from 'vitest';
import { Roster } from '../players/Roster';
import { RaceControl } from './RaceControl';
import type { RaceState } from '@after-hours/shared';

function lobby(): Roster {
    const roster: Roster = new Roster();
    for (const id of ['host', 'guest']) {
        roster.join(id, { playerId: id, token: crypto.randomUUID() });
    }
    return roster;
}
test('Выбор трассы и старт доступны владельцу, выбор машин может совпадать', (): void => {
    const roster: Roster = lobby();
    const game: RaceControl = new RaceControl(roster);
    expect(game.command('guest', { type: 'SELECT_TRACK', track: 'bay' })).toBe(false);
    expect(game.command('host', { type: 'SELECT_TRACK', track: 'bay' })).toBe(true);
    for (const id of ['host', 'guest']) {
        game.command(id, { type: 'SELECT_CAR', car: 'vector' });
    }
    roster.ready('host', true);
    expect(game.command('host', { type: 'START' })).toBe(false);
    roster.ready('guest', true);
    expect(game.command('guest', { type: 'START' })).toBe(false);
    expect(game.command('host', { type: 'START' })).toBe(true);
    expect(game.command('host', { type: 'START' })).toBe(false);
    expect(game.view().race?.track).toBe('bay');
    expect(game.view().race?.drivers[1]?.car).toBe('vector');
});
test('Выход из загрузки и тайм-аут возвращают состав с пустой готовностью', (): void => {
    const roster: Roster = lobby();
    const game: RaceControl = new RaceControl(roster);
    roster.ready('host', true);
    roster.ready('guest', true);
    game.command('host', { type: 'START' });
    expect(game.tick(Date.now() + 45001)).toBe(true);
    expect(game.view().race).toBeNull();
    expect(roster.snapshot('ROOM01').players[0]?.ready).toBe(false);
});
test('Возврат из результатов разрешён владельцу и защищён от команды прошлого заезда', (): void => {
    const roster: Roster = lobby();
    const game: RaceControl = new RaceControl(roster);
    roster.ready('host', true);
    roster.ready('guest', true);
    game.command('host', { type: 'START' });
    const race: RaceState | null = game.view().race;
    if (!race) {
        throw new Error('Ожидалась загрузка.');
    }
    game.command('host', { type: 'LOADED', raceId: race.id });
    expect(race.startAt).toBeNull();
    game.command('guest', { type: 'LOADED', raceId: race.id });
    expect(race.startAt).not.toBeNull();
    race.finished = true;
    const recovered: RaceControl = new RaceControl(roster, structuredClone(game.save()));
    expect(recovered.command('guest', { type: 'REMATCH', raceId: race.id })).toBe(false);
    expect(recovered.command('host', { type: 'REMATCH', raceId: 'old' })).toBe(false);
    expect(recovered.command('host', { type: 'REMATCH', raceId: race.id })).toBe(true);
    expect(recovered.view().race).toBeNull();
    expect(recovered.command('host', { type: 'START' })).toBe(false);
});
