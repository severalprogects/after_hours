/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/core/Physics/physicsEngineComponent.js';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import HavokPhysics from '@babylonjs/havok';
import { GATES, PHYSICS_HZ, crossed, lane, grid, onRoad } from '@after-hours/game-rules';
import type { TrackId, CarId, Pose, Point } from '@after-hours/shared';
import { Palette } from '../graphics/Palette';
import { VehiclePhysics, type Control } from '../physics/VehiclePhysics';
import { buildCar } from '../vehicles/buildCar';
import { buildTrack } from './buildTrack';

// В Node нет Canvas. Сохраняем исходный режим границ DynamicTexture без рисования.
vi.mock('../graphics/lighting', (): Record<string, unknown> => ({
    lighting: vi.fn(),
    asphalt: vi.fn(),
    texture(scene: Scene): Texture {
        const image: Texture = new Texture(null, scene);
        image.wrapV = Texture.CLAMP_ADDRESSMODE;
        return image;
    },
}));

function verifyRoad(scene: Scene): void {
    const surface: unknown = scene.getMeshByName('asphalt')?.material;
    if (!(surface instanceof StandardMaterial)) {
        throw new Error('У дороги нет материала.');
    }
    expect(surface.emissiveTexture?.wrapV).toBe(Texture.WRAP_ADDRESSMODE);
}

// Направляем машину к точке впереди по трассе, без перестановки физического тела.
function steering(pose: Pose, target: Point): Control {
    const delta: number = Math.atan2(target.x - pose.x, target.z - pose.z) - pose.yaw;
    const angle: number = Math.atan2(Math.sin(delta), Math.cos(delta));
    return {
        gas: pose.speed < 21 ? 1 : 0,
        brake: false,
        steer: Math.max(-1, Math.min(1, 3 * angle)),
    };
}

function driveLap(scene: Scene, track: TrackId, vehicle: VehiclePhysics): number {
    let sample: number = 0;
    let passed: number = 0;
    vehicle.place(grid(0));
    for (let i: number = 0; i < 90 * PHYSICS_HZ && passed < GATES; i++) {
        const before: Pose = vehicle.pose();
        const target: Point = lane(track, sample / 256);
        if (Math.hypot(target.x - before.x, target.z - before.z) < 8) {
            sample++;
        }
        vehicle.advance(steering(before, lane(track, sample / 256)));
        scene.getPhysicsEngine()?._step(1 / PHYSICS_HZ);
        const after: Pose = vehicle.pose();
        if (!onRoad(track, after)) {
            throw new Error('Машина вышла за допустимые границы дороги.');
        }
        if (crossed(before, after, lane(track, (passed + 1) / GATES))) {
            passed++;
        }
    }
    return passed;
}

test.each<[TrackId, CarId]>([
    ['pier', 'pulse'],
    ['pier', 'vector'],
    ['bay', 'pulse'],
    ['bay', 'vector'],
])(
    'На трассе %s разметка повторяется, машина %s проходит круг через все ворота',
    async (track: TrackId, model: CarId): Promise<void> => {
        const resolve: NodeJS.RequireResolve = createRequire(import.meta.url).resolve;
        const wasmBinary: ArrayBuffer = Uint8Array.from(
            readFileSync(resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm')),
        ).buffer;
        const plugin: HavokPlugin = new HavokPlugin(false, await HavokPhysics({ wasmBinary }));
        const engine: NullEngine = new NullEngine();
        const scene: Scene = new Scene(engine);
        try {
            scene.enablePhysics(Vector3.Zero(), plugin);
            const palette: Palette = new Palette(scene);
            buildTrack(palette, track);
            verifyRoad(scene);
            const car: VehiclePhysics = new VehiclePhysics(buildCar(palette, model), plugin, model);
            expect(driveLap(scene, track, car)).toBe(GATES);
        } finally {
            scene.dispose();
            engine.dispose();
        }
    },
);
