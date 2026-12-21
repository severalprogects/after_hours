import type { Member } from '@after-hours/protocol';

/** Показывает приглашение только единственному игроку, пока тот не готов. */
export function readiness(players: readonly Member[]): string {
    const count: number = players.filter((member: Member): boolean => member.ready).length;
    if (count === players.length) {
        return 'Все участники готовы.';
    }
    if (players.length === 1) {
        return 'Пригласи друзей по коду комнаты.';
    }
    return 'Готовы ' + count + ' из ' + players.length + '.';
}
