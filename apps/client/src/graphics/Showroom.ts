import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { CarId } from '@after-hours/shared';
import { buildCar } from '../vehicles/buildCar';
import { Palette } from './Palette';

/** Использует реальные модели машин в меню. Рендер нужен только при смене вида. */
export class Showroom {
    private readonly engine: Engine;
    private readonly scene: Scene;
    private readonly camera: FreeCamera;
    private readonly cars: Record<CarId, Mesh>;
    private front: boolean = false;

    public constructor(canvas: HTMLCanvasElement) {
        this.engine = new Engine(canvas, false, { alpha: true, preserveDrawingBuffer: true });
        this.scene = new Scene(this.engine);
        this.scene.clearColor = new Color4(0, 0, 0, 0);
        this.camera = new FreeCamera('showroom', new Vector3(4, 2, -5), this.scene);
        this.camera.minZ = 0.1;
        this.camera.fov = 0.58;
        const light: HemisphericLight = new HemisphericLight(
            'ambient',
            new Vector3(0, 1, 0),
            this.scene,
        );
        light.diffuse = Color3.FromHexString('#92a3ff');
        light.groundColor = Color3.FromHexString('#4448be');
        const rim: DirectionalLight = new DirectionalLight(
            'moon',
            new Vector3(-0.6, -1, 0.2),
            this.scene,
        );
        rim.diffuse = Color3.FromHexString('#b8cfff');
        rim.intensity = 1.5;
        const palette: Palette = new Palette(this.scene);
        this.cars = { pulse: buildCar(palette, 'pulse'), vector: buildCar(palette, 'vector') };
        window.addEventListener('resize', (): void => this.paint());
    }

    /** Скрывает вторую модель и поворачивает камеру для осмотра в гараже. */
    public select(id: CarId, front: boolean): void {
        this.front = front;
        this.cars.pulse.setEnabled(id === 'pulse');
        this.cars.vector.setEnabled(id === 'vector');
        this.paint();
    }

    private paint(): void {
        const canvas: HTMLCanvasElement | null = this.engine.getRenderingCanvas();
        if (!canvas || canvas.clientWidth === 0) {
            return;
        }
        this.engine.setHardwareScalingLevel(Math.max(1, canvas.clientWidth / 322));
        this.engine.resize();
        const aspect: number = canvas.clientWidth / canvas.clientHeight;
        const scale: number = Math.max(1, 1.7 / aspect);
        this.camera.position.set(
            (this.front ? 4.8 : -4.9) * scale,
            1.8 * scale,
            (this.front ? 3.65 : -3.92) * scale,
        );
        this.camera.setTarget(new Vector3(0, 0.64, 0));
        this.scene.executeWhenReady((): void => this.scene.render());
    }
}
