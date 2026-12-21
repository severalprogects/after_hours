import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Physics/physicsEngineComponent.js';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import HavokPhysics from '@babylonjs/havok';
import wasm from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import { PHYSICS_HZ } from '@after-hours/game-rules';
import type { Pose, Driver, RaceState } from '@after-hours/shared';
import { buildTrack } from '../tracks/buildTrack';
import { Controls } from '../input/Controls';
import { buildCar } from '../vehicles/buildCar';
import { VehiclePhysics } from '../physics/VehiclePhysics';
import { RemoteVehicle } from '../vehicles/RemoteVehicle';
import { Palette } from './Palette';

interface WorldOptions {
    canvas: HTMLCanvasElement;
    race: RaceState;
    id: string;
}

/** Жизненный цикл одной 3D-сцены, включая физику, камеру и ввод. */
export class DriveWorld {
    private readonly engine: Engine;
    private readonly scene: Scene;
    private readonly camera: FreeCamera;
    private readonly controls: Controls = new Controls();
    private readonly opponents: Map<string, RemoteVehicle> = new Map();
    private readonly vehicle: VehiclePhysics;
    private readonly resize: () => void = (): void => {
        const canvas: HTMLCanvasElement | null = this.engine.getRenderingCanvas();
        if (canvas) {
            const height: number =
                localStorage.getItem('after_hours.resolution') === 'high' ? 540 : 320;
            this.engine.setHardwareScalingLevel(Math.max(1, canvas.clientHeight / height));
            this.engine.resize();
        }
    };
    private heading: number = 0;
    private enabled: boolean = false;

    private constructor(engine: Engine, plugin: HavokPlugin, options: WorldOptions) {
        this.engine = engine;
        this.resize();
        this.scene = new Scene(engine);
        this.scene.enablePhysics(Vector3.Zero(), plugin);
        this.scene.getPhysicsEngine()?.setTimeStep(1 / PHYSICS_HZ);
        this.scene.getPhysicsEngine()?.setSubTimeStep(1000 / PHYSICS_HZ);
        const palette: Palette = new Palette(this.scene);
        buildTrack(palette, options.race.track);
        this.vehicle = this.spawn(palette, plugin, options);
        this.camera = new FreeCamera('chase', new Vector3(0, 3, -9), this.scene);
        this.camera.minZ = 0.15;
        this.camera.maxZ = 550;
        this.camera.fov = 0.93;
        this.scene.activeCamera = this.camera;
        this.scene.onBeforePhysicsObservable.add((): void => {
            this.vehicle.advance(
                this.enabled ? this.controls.read() : { gas: 0, steer: 0, brake: true },
            );
        });
        this.chase(this.vehicle.pose());
        window.addEventListener('resize', this.resize);
    }

    /** Загружает локальный WASM и подготавливает шейдеры до подтверждения старта. */
    public static async load(options: WorldOptions): Promise<DriveWorld> {
        const module: Awaited<ReturnType<typeof HavokPhysics>> = await HavokPhysics({
            locateFile: (): string => wasm,
        });
        const engine: Engine = new Engine(options.canvas, false, { preserveDrawingBuffer: false });
        let world: DriveWorld | undefined;
        try {
            world = new DriveWorld(engine, new HavokPlugin(false, module), options);
            world.scene.render();
            await world.scene.whenReadyAsync();
            return world;
        } catch (error: unknown) {
            if (world) {
                world.dispose();
            } else {
                engine.dispose();
            }
            throw error;
        }
    }

    /** Выводит кадр и отдаёт координаты локальной машины для передачи серверу. */
    public render(enabled: boolean): Pose {
        this.engine.beginFrame();
        this.enabled = enabled;
        const now: number = performance.now();
        for (const other of this.opponents.values()) {
            other.draw(now);
        }
        this.chase(this.vehicle.pose());
        this.scene.render();
        this.engine.endFrame();
        return this.vehicle.pose();
    }

    /** Применяет коррекцию своей машины только по прямому указанию сервера. */
    public apply(race: RaceState, correct: boolean): void {
        for (const driver of race.drivers) {
            const remote: RemoteVehicle | undefined = this.opponents.get(driver.id);
            if (remote) {
                remote.update(driver);
            } else if (correct) {
                this.vehicle.place(driver);
            }
        }
    }

    /** Останавливает ввод, освобождает сцену, физический мир и WebGL. */
    public dispose(): void {
        this.controls.dispose();
        window.removeEventListener('resize', this.resize);
        this.scene.dispose();
        this.engine.dispose();
    }

    private spawn(palette: Palette, plugin: HavokPlugin, options: WorldOptions): VehiclePhysics {
        const self: Driver | undefined = options.race.drivers.find(
            (d: Driver): boolean => d.id === options.id,
        );
        if (!self) {
            throw new Error('Игрок отсутствует в стартовом составе.');
        }
        for (const driver of options.race.drivers) {
            if (driver.id !== self.id) {
                this.opponents.set(
                    driver.id,
                    new RemoteVehicle(buildCar(palette, driver.car), driver),
                );
            }
        }
        const vehicle: VehiclePhysics = new VehiclePhysics(
            buildCar(palette, self.car),
            plugin,
            self.car,
        );
        vehicle.place(self);
        this.heading = self.yaw;
        return vehicle;
    }

    private chase(pose: Pose): void {
        const delta: number = pose.yaw - this.heading;
        const smoothing: number = 1 - Math.exp(-this.engine.getDeltaTime() / 95);
        this.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * smoothing;
        const sin: number = Math.sin(this.heading);
        const cos: number = Math.cos(this.heading);
        const gap: number = 7.15 + Math.abs(pose.speed) * 0.035;
        this.camera.position.set(pose.x - sin * gap, 3.1, pose.z - cos * gap);
        this.camera.setTarget(new Vector3(pose.x + sin * 6, 1.28, pose.z + cos * 6));
    }
}
