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

/** Отслеживает клавиши по физическому коду независимо от раскладки. */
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
