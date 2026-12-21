import type { Control } from '../physics/VehiclePhysics';

const keys: Set<string> = new Set([
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
]);

/** Поддерживает клавиатуру и одновременные нажатия на экранные кнопки. */
export class Controls {
    private readonly held: Set<string> = new Set();
    private readonly abort: AbortController = new AbortController();

    public constructor() {
        const options: AddEventListenerOptions = { signal: this.abort.signal };
        window.addEventListener(
            'keydown',
            (e: KeyboardEvent): void => {
                if (keys.has(e.code)) {
                    e.preventDefault();
                    this.held.add(e.code);
                }
            },
            options,
        );
        window.addEventListener(
            'keyup',
            (e: KeyboardEvent): void => {
                this.held.delete(e.code);
            },
            options,
        );
        window.addEventListener('blur', (): void => this.held.clear(), options);
        this.touch(options);
    }
    private touch(options: AddEventListenerOptions): void {
        for (const button of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
            const key: string = button.dataset.key ?? '';
            button.addEventListener(
                'pointerdown',
                (e: PointerEvent): void => {
                    button.setPointerCapture(e.pointerId);
                    this.held.add(key);
                },
                options,
            );
            button.addEventListener(
                'lostpointercapture',
                (): void => {
                    this.held.delete(key);
                },
                options,
            );
        }
    }

    /** Встречные нажатия компенсируются. */
    public read(): Control {
        return {
            gas: this.key('KeyW', 'ArrowUp') - this.key('KeyS', 'ArrowDown'),
            steer: this.key('KeyD', 'ArrowRight') - this.key('KeyA', 'ArrowLeft'),
            brake: this.held.has('Space'),
        };
    }

    /** Убирает все обработчики при переходе в лобби. */
    public dispose(): void {
        this.abort.abort();
    }

    private key(a: string, b: string): number {
        return this.held.has(a) || this.held.has(b) ? 1 : 0;
    }
}
