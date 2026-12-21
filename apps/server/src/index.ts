import { roomCodeSchema, LOBBY_VERSION } from '@after-hours/protocol';
export { LobbyRoom as GameRoom } from './rooms/LobbyRoom';

interface Bindings {
    readonly ROOMS: DurableObjectNamespace;
}

function generateCode(): string {
    const alphabet: string = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(6));
    return Array.from(bytes, (value: number): string =>
        alphabet.charAt(value % alphabet.length),
    ).join('');
}

async function create(request: Request, rooms: DurableObjectNamespace): Promise<Response> {
    for (let attempt: number = 0; attempt < 5; attempt++) {
        const result: Response = await rooms.getByName(generateCode()).fetch(request.clone());
        if (result.status !== 409) {
            return result;
        }
    }
    return new Response(null, { status: 503 });
}

export default {
    /** Назначает код новой комнате. По коду из запроса разрешено только подключение к существующей. */
    fetch(request: Request, env: Bindings): Response | Promise<Response> {
        const url: URL = new URL(request.url);
        if (url.pathname === '/api/health') {
            return Response.json({ version: LOBBY_VERSION });
        }
        const creating: boolean = url.pathname === '/api/rooms';
        const match: RegExpExecArray | null = /^\/api\/rooms\/([^/]+)$/u.exec(url.pathname);
        if (!creating && (!match || !roomCodeSchema.safeParse(match[1]).success)) {
            return new Response(null, { status: 404 });
        }
        if (
            request.method !== 'GET' ||
            request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
        ) {
            return new Response(null, { status: 426 });
        }
        if (creating) {
            return create(request, env.ROOMS);
        }
        return env.ROOMS.getByName(roomCodeSchema.parse(match?.[1])).fetch(request);
    },
} satisfies ExportedHandler<Bindings>;
