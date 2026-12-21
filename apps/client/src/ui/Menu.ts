import { CARS, TRACKS, point, LAPS } from '@after-hours/game-rules';
import type { CarId, TrackId, Point } from '@after-hours/shared';
import type * as Graphics from '../graphics/Showroom';
import { skyline } from '../graphics/skyline';
import { element } from './element';

type Page = 'home' | 'join' | 'garage' | 'options' | 'active';

/** Отвечает за навигацию до старта, настройки детализации и осмотр машин. */
export class Menu {
    private page: Page = 'home';
    private car: CarId = localStorage.getItem('after_hours.car') === 'vector' ? 'vector' : 'pulse';
    private preview: Graphics.Showroom | null = null;

    public get selected(): CarId {
        return this.car;
    }

    /** Подключает управление меню без обязательной загрузки физики Havok. */
    public start(): void {
        void this.prepare();
        element('play').onclick = (): void => this.open('join');
        element('cars').onclick = (): void => this.open('garage');
        element('settings').onclick = (): void => this.open('options');
        for (const button of document.querySelectorAll<HTMLElement>('[data-back]')) {
            button.onclick = (): void => this.open('home');
        }
        for (const id of ['previous', 'next']) {
            element(id).onclick = (): void =>
                this.choose(this.car === 'pulse' ? 'vector' : 'pulse');
        }
        const resolution: HTMLSelectElement = element('resolution');
        resolution.value = localStorage.getItem('after_hours.resolution') ?? 'pixel';
        resolution.onchange = (): void =>
            localStorage.setItem('after_hours.resolution', resolution.value);
        window.addEventListener('keydown', (event: KeyboardEvent): void => this.navigate(event));
        this.open('home');
    }

    /** Смена экрана не создаёт второй сетевой канал. */
    public open(page: Page): void {
        this.page = page;
        for (const name of ['home', 'join', 'garage', 'options', 'active']) {
            element(name).hidden = name !== page;
        }
        element('menu').dataset.page = page;
        element('title').hidden = page !== 'home';
        element('status').hidden = page !== 'join' && page !== 'active';
        this.choose(this.car);
        if (page === 'join') {
            element('nickname').focus();
        }
    }

    /** Сохраняет выбранную модель для новой комнаты. */
    public choose(car: CarId): void {
        this.car = car;
        localStorage.setItem('after_hours.car', car);
        element('model').textContent = CARS[car];
        element('specs').replaceChildren(
            ...['Скорость', 'Разгон', 'Управление'].map((label: string, i: number): HTMLElement => {
                const line: HTMLElement = document.createElement('div');
                const score: number = (car === 'pulse' ? [7, 9, 9] : [9, 7, 7])[i] ?? 0;
                line.textContent = label;
                const bar: HTMLElement = document.createElement('span');
                bar.style.setProperty('--score', score * 10 + '%');
                line.append(bar);
                return line;
            }),
        );
        this.preview?.select(this.car, this.page === 'garage');
    }

    /** Схема выбора трассы использует ту же кривую, что и контрольные ворота. */
    public map(track: TrackId): void {
        const ctx: CanvasRenderingContext2D | null =
            element<HTMLCanvasElement>('course').getContext('2d');
        if (!ctx) {
            return;
        }
        const center: number = track === 'pier' ? 85 : 116;
        const start: Point = point(track, 0);
        let prev: Point = start;
        let distance: number = 0;
        ctx.clearRect(0, 0, 180, 128);
        ctx.beginPath();
        for (let i: number = 0; i <= 240; i++) {
            const p: Point = point(track, i / 240);
            ctx.lineTo(90 + (p.x - center) * 0.35, 64 - p.z * 0.35);
            distance += Math.hypot(p.x - prev.x, p.z - prev.z);
            prev = p;
        }
        ctx.strokeStyle = '#22ffad';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(86 - center * 0.35, 60, 8, 8);
        element('route').textContent =
            TRACKS[track] + ' · ' + LAPS + ' круга · ' + Math.round(distance) + ' м / круг';
    }

    private async prepare(): Promise<void> {
        await document.fonts.ready;
        skyline(element('skyline'));
        try {
            const module: typeof Graphics = await import('../graphics/Showroom');
            this.preview = new module.Showroom(element('preview'));
            this.preview.select(this.car, this.page === 'garage');
        } catch (error: unknown) {
            element('preview').hidden = true;
            if (error instanceof Error) {
                element('notice').textContent = 'Для 3D нужен WebGL.';
            }
        }
    }

    private navigate(event: KeyboardEvent): void {
        if (this.page === 'active' || !element('game').hidden) {
            return;
        }
        if (event.key === 'Escape') {
            this.open('home');
            return;
        }
        if (this.page === 'garage' && ['ArrowRight', 'ArrowLeft'].includes(event.key)) {
            element('next').click();
        }
        if (this.page !== 'home') {
            return;
        }
        this.navigateHome(event);
    }

    private navigateHome(event: KeyboardEvent): void {
        const actions: HTMLElement[] = [element('play'), element('cars'), element('settings')];
        const index: number = actions.findIndex(
            (item: HTMLElement): boolean => item === document.activeElement,
        );
        if (event.key === 'Enter' && index < 0) {
            event.preventDefault();
            element('play').click();
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            actions[(Math.max(0, index) + (event.key === 'ArrowDown' ? 1 : 2)) % 3]?.focus();
        }
    }
}
