import { expect, test } from 'vitest';
import { commandSchema, encode, envelopeSchema, eventSchema, LOBBY_VERSION } from './lobby';

test('Вход проверяет ник и запрещает клиенту назначать себе права', (): void => {
    const request: unknown = JSON.parse(encode({ type: 'JOIN', name: '  Пилот 7  ' }));
    const packet: { version: number; data: unknown } = envelopeSchema.parse(request);
    expect(packet.version).toBe(LOBBY_VERSION);
    expect(commandSchema.parse(packet.data)).toEqual({ type: 'JOIN', name: 'Пилот 7' });
    for (const name of ['  ', '<test>', 'И'.repeat(21), 'test\r\nmore']) {
        expect(commandSchema.safeParse({ type: 'JOIN', name }).success).toBe(false);
    }
    expect(
        commandSchema.safeParse({ type: 'PLAYER_READY', ready: true, playerId: 'other' }).success,
    ).toBe(false);
    expect(commandSchema.safeParse({ type: 'JOIN', name: 'Пилот', owner: true }).success).toBe(
        false,
    );
});
test('В снимке не может быть чужих ключей, дубликатов или отключённого владельца', (): void => {
    const id: string = crypto.randomUUID();
    const player: Record<string, unknown> = { id, name: 'Водитель', ready: true, connected: true };
    const valid: Record<string, unknown> & { room: Record<string, unknown> } = {
        at: 1000,
        game: { track: 'pier', choices: {}, race: null },
        type: 'ROOM_STATE',
        room: { code: 'MX1000', ownerId: id, capacity: 6, players: [player] },
    };
    expect(eventSchema.safeParse(valid).success).toBe(true);
    for (const players of [
        [player, player],
        [{ ...player, token: crypto.randomUUID() }],
        [{ ...player, connected: false }],
    ]) {
        expect(eventSchema.safeParse({ ...valid, room: { ...valid.room, players } }).success).toBe(
            false,
        );
    }
});
