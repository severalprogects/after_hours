import { RaceScreen } from './ui/RaceScreen';
import { element } from './ui/element';
import type { Command, Match } from '@after-hours/protocol';
import type { RaceState } from '@after-hours/shared';
import { Menu } from './ui/Menu';
import { readiness } from './ui/readiness';
import {
    playerNameSchema,
    roomCodeSchema,
    type Lobby,
    type Member,
    type Refusal,
} from '@after-hours/protocol';
import { RoomConnection, type RoomView } from './network/RoomConnection';

const messages: Record<Refusal | 'LEFT' | 'OFFLINE', string> = {
    RACE_BUSY: 'В комнате уже идёт заезд. Дождись возвращения в лобби.',
    ROOM_NOT_FOUND: 'Комната не найдена. Проверь код приглашения.',
    ROOM_FULL: 'Комната заполнена. Все шесть мест заняты.',
    INVALID_SESSION: 'Сеанс истёк. Войди в комнату заново.',
    INVALID_MESSAGE: 'Не удалось прочитать сообщение. Обнови страницу.',
    VERSION_MISMATCH: 'Версия игры изменилась. Обнови страницу.',
    SESSION_REPLACED: 'Сеанс открыт в другой вкладке.',
    TIMEOUT: 'Время на подключение истекло. Войди заново.',
    OFFLINE: 'Нет связи с сервером. Попробуй ещё раз.',
    LEFT: 'Ты вышел из комнаты.',
};

/** Показывает состав и готовность только по подтверждённому сервером состоянию. */
export class RoomPanel implements RoomView {
    private readonly form: HTMLFormElement = element('join');
    private readonly name: HTMLInputElement = element('nickname');
    private readonly code: HTMLInputElement = element('code');
    private readonly ready: HTMLButtonElement = element('ready');
    private readonly status: HTMLElement = element('status');
    private readonly active: HTMLElement = element('active');
    private readonly connection: RoomConnection = new RoomConnection(this);
    private readonly screen: RaceScreen = new RaceScreen((command: Command): void =>
        this.connection.send(command),
    );
    private readonly car: HTMLSelectElement = element('car');
    private readonly track: HTMLSelectElement = element('track');
    private readonly launch: HTMLButtonElement = element('launch');
    private confirmed: boolean = false;
    private readonly menu: Menu = new Menu();
    private entered: string | null = null;

    /** Связывает форму с сетевой комнатой и восстанавливает вкладку. */
    public start(): void {
        this.menu.start();
        this.setupChoices();
        this.setupForm();
    }
    private setupChoices(): void {
        this.car.onchange = (): void =>
            this.connection.send({
                type: 'SELECT_CAR',
                car: this.car.value === 'pulse' ? 'pulse' : 'vector',
            });
        this.track.onchange = (): void =>
            this.connection.send({
                type: 'SELECT_TRACK',
                track: this.track.value === 'pier' ? 'pier' : 'bay',
            });
        this.launch.onclick = (): void => this.connection.send({ type: 'START' });
        element('exit').onclick = (): void => this.connection.leave();
    }
    private setupForm(): void {
        this.name.value = localStorage.getItem('after_hours.nickname') ?? '';
        element('create').onclick = (): void => this.enter(true);
        this.form.onsubmit = (event: SubmitEvent): void => {
            event.preventDefault();
            this.enter(false);
        };
        this.ready.onclick = (): void =>
            this.connection.send({ type: 'PLAYER_READY', ready: !this.confirmed });
        element('leave').onclick = (): void => this.connection.leave();
        window.addEventListener('pagehide', (): void => this.connection.pause());
        window.addEventListener('pageshow', (event: PageTransitionEvent): void => {
            if (event.persisted) {
                this.connection.restore();
            }
        });
        this.connection.restore();
    }

    /** Запрещает повторный вход, пока нет ответа на первый запрос. */
    public pending(retry: boolean): void {
        this.screen.close();
        this.disable(true);
        this.status.textContent = retry ? 'Восстанавливаем соединение…' : 'Подключаемся…';
    }

    /** Возвращает доступ к форме при отказе или выходе. */
    public failed(reason: Refusal | 'OFFLINE' | 'LEFT'): void {
        this.disable(false);
        this.screen.close();
        this.menu.open('join');
        this.entered = null;
        this.active.hidden = true;
        this.form.hidden = false;
        element('title').hidden = true;
        this.status.textContent = messages[reason];
    }

    /** Строит список из безопасных текстовых узлов, различая себя и владельца. */
    public show(room: Lobby, id: string, game: Match): void {
        if (game.race) {
            this.screen.show(game.race, id, room.ownerId === id);
            return;
        }
        this.screen.close();
        if (this.entered !== id) {
            this.entered = id;
            this.menu.open('active');
            if (!game.choices[id] && this.menu.selected !== 'pulse') {
                this.connection.send({ type: 'SELECT_CAR', car: this.menu.selected });
            }
        }
        this.car.value = game.choices[id] ?? 'pulse';
        this.menu.choose(game.choices[id] ?? 'pulse');
        this.menu.map(game.track);
        this.updateControls(room, id, game);
        this.disable(false);
        this.renderRoster(room, id);
    }
    private updateControls(room: Lobby, id: string, game: Match): void {
        this.track.value = game.track;
        this.track.disabled = room.ownerId !== id;
        this.launch.hidden = room.ownerId !== id;
        this.launch.textContent = room.players.length === 1 ? 'Начать тренировку' : 'Начать заезд';
        this.launch.disabled = !room.players.every(
            (member: Member): boolean => member.connected && member.ready,
        );
    }

    private renderRoster(room: Lobby, id: string): void {
        this.active.hidden = false;
        this.form.hidden = true;
        element('title').hidden = true;
        element('key').textContent = room.code;
        element('count').textContent = room.players.length + ' / ' + room.capacity;
        element('members').replaceChildren(
            ...room.players.map((member: Member): HTMLElement =>
                this.row(member, id, room.ownerId),
            ),
        );
        this.confirmed = room.players.some(
            (member: Member): boolean => member.id === id && member.ready,
        );
        this.ready.textContent = this.confirmed ? 'Отменить готовность' : 'Я готов';
        this.ready.setAttribute('aria-pressed', String(this.confirmed));
        this.status.textContent = readiness(room.players);
    }

    /** Уточняет расхождение с серверными часами. */
    public clock(at: number, sent?: number): void {
        this.screen.clock(at, sent);
    }
    /** Обновляет модели соперников без перестроения лобби. */
    public frame(race: RaceState, correct: boolean): void {
        this.screen.frame(race, correct);
    }
    private disable(disabled: boolean): void {
        element<HTMLFieldSetElement>('fields').disabled = disabled;
        this.ready.disabled = disabled;
    }

    private enter(creating: boolean): void {
        const code: string = creating ? '' : this.code.value.trim().toUpperCase();
        const name: string = this.name.value.trim();
        if (!playerNameSchema.safeParse(name).success) {
            this.status.textContent =
                'Ник до 20 символов. Введи буквы, цифры, пробелы, точку, дефис или подчёркивание.';
            this.name.focus();
            return;
        }
        if (!creating && !roomCodeSchema.safeParse(code).success) {
            this.status.textContent = 'Код состоит из шести латинских букв или цифр.';
            this.code.focus();
            return;
        }
        localStorage.setItem('after_hours.nickname', name);
        this.connection.join(name, code);
    }

    private row(player: Member, id: string, owner: string | null): HTMLElement {
        const row: HTMLElement = document.createElement('li');
        const name: HTMLElement = document.createElement('div');
        name.textContent = player.name + (player.id === id ? ' · ты' : '');
        if (player.id === owner) {
            const badge: HTMLElement = document.createElement('small');
            badge.textContent = 'Владелец';
            name.append(badge);
        }
        const state: HTMLElement = document.createElement('span');
        state.textContent = !player.connected ? 'Нет связи' : player.ready ? 'Готов' : 'Ожидает';
        row.className = player.ready ? 'confirmed' : '';
        row.append(name, state);
        return row;
    }
}
