import { roomCodeSchema, roomStatusSchema, type RoomStatus } from '@after-hours/protocol';

function element<T extends HTMLElement>(id: string): T {
    const value: HTMLElement | null = document.getElementById(id);
    if (!value) {
        throw new Error('Отсутствует элемент ' + id);
    }
    return value as T;
}

/** Показывает состояние подключения к комнате и обрабатывает действия участника. */
export class RoomPanel {
    private readonly form: HTMLFormElement = element('join');
    private readonly input: HTMLInputElement = element('code');
    private readonly create: HTMLButtonElement = element('create');
    private readonly leave: HTMLButtonElement = element('leave');
    private readonly status: HTMLElement = element('status');
    private readonly panel: HTMLElement = element('active');
    private socket: WebSocket | null = null;

    /** Подключает стенд к разметке и открывает доступ к действиям. */
    public start(): void {
        this.create.onclick = (): void =>
            this.open(crypto.randomUUID().slice(0, 6).toUpperCase(), true);
        this.form.onsubmit = (event: SubmitEvent): void => {
            event.preventDefault();
            this.open(this.input.value.trim().toUpperCase(), false);
        };
        this.leave.onclick = (): void => this.disconnect('Ты вышел из комнаты.');
        window.addEventListener('pagehide', (): void => this.disconnect('Соединение закрыто.'));
    }

    private open(code: string, create: boolean): void {
        if (!roomCodeSchema.safeParse(code).success) {
            this.status.textContent = 'Код состоит из шести латинских букв или цифр.';
            return;
        }
        if (this.socket) {
            return;
        }
        this.status.textContent = 'Подключаемся…';
        const url: URL = new URL('/api/rooms/' + code, location.origin);
        url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        if (create) {
            url.searchParams.set('create', '1');
        }
        const socket: WebSocket = new WebSocket(url);
        this.socket = socket;
        socket.onmessage = (event: MessageEvent<string>): void => this.receive(event.data);
        socket.onclose = (): void => {
            if (socket === this.socket) {
                this.disconnect('Нет связи. Проверь код, наличие свободных мест и запуск Worker.');
            }
        };
    }

    private receive(payload: string): void {
        try {
            const data: unknown = JSON.parse(payload);
            const room: RoomStatus = roomStatusSchema.parse(data);
            element('key').textContent = room.code;
            element('count').textContent = room.count + ' / ' + room.capacity;
            this.form.hidden = true;
            this.panel.hidden = false;
            this.status.textContent =
                room.count === 1
                    ? 'Открой вторую вкладку и введи этот код.'
                    : 'Соединение установлено. Состав синхронизирован.';
        } catch (error: unknown) {
            this.disconnect(
                error instanceof SyntaxError ? 'Повреждено сообщение.' : 'Проверь версию клиента.',
            );
        }
    }

    private disconnect(message: string): void {
        this.socket?.close();
        this.socket = null;
        this.form.hidden = false;
        this.panel.hidden = true;
        this.status.textContent = message;
    }
}
