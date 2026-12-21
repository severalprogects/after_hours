import { roomCodeSchema, PROTOCOL_VERSION } from '@after-hours/protocol';

export { GameRoom } from './rooms/GameRoom';

interface Bindings {
    readonly ROOMS: DurableObjectNamespace;
}

export default {
    /** Маршрутизирует локальные и развёрнутые запросы одинаково. */
    fetch(request: Request, env: Bindings): Response | Promise<Response> {
        const url: URL = new URL(request.url);
        if (url.pathname === '/api/health') {
            return Response.json({ version: PROTOCOL_VERSION });
        }
        const match: RegExpExecArray | null = /^\/api\/rooms\/([^/]+)$/u.exec(url.pathname);
        if (!match || !roomCodeSchema.safeParse(match[1]).success) {
            return new Response(null, { status: 404 });
        }
        if (
            request.method !== 'GET' ||
            request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
        ) {
            return new Response(null, { status: 426 });
        }
        const code: string = roomCodeSchema.parse(match[1]);
        return env.ROOMS.getByName(code).fetch(request);
    },
} satisfies ExportedHandler<Bindings>;
