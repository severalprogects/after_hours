import { encode, type Refusal } from '@after-hours/protocol';

/** Метаданные, доступные после спящего режима Durable Object. */
export type Peer =
    | { state: 'pending'; creating: boolean; until: number }
    | { state: 'joined'; id: string }
    | { state: 'closed' };

/** Читает собственную метку сервера. Закрытые сокеты не могут отправлять команды. */
export function peer(socket: WebSocket): Peer {
    return socket.deserializeAttachment() ?? { state: 'closed' };
}
/** Отзывает права до закрытия, чтобы позднее событие не затронуло новый сокет. */
export function end(socket: WebSocket, reason?: Refusal): void {
    socket.serializeAttachment({ state: 'closed' });
    if (socket.readyState !== WebSocket.OPEN) {
        return;
    }
    if (reason) {
        socket.send(encode({ type: 'ERROR', reason }));
    }
    socket.close(reason ? 4000 : 1000, reason ?? '');
}
