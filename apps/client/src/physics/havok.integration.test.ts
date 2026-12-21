/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/core/Physics/physicsEngineComponent.js';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import HavokPhysics from '@babylonjs/havok';
import { expect, test } from 'vitest';

import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VehiclePhysics } from './VehiclePhysics';
import { Palette } from '../graphics/Palette';
import { buildCar } from '../vehicles/buildCar';

test('Babylon.js подключает Havok из локального модуля WebAssembly', async (): Promise<void> => {
    const resolve: NodeJS.RequireResolve = createRequire(import.meta.url).resolve;
    const path: string = resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm');
    const wasmBinary: ArrayBuffer = Uint8Array.from(readFileSync(path)).buffer;
    const havok: Awaited<ReturnType<typeof HavokPhysics>> = await HavokPhysics({ wasmBinary });
    const engine: NullEngine = new NullEngine();
    const scene: Scene = new Scene(engine);
    try {
        expect(scene.enablePhysics(null, new HavokPlugin(true, havok))).toBe(true);
        expect(scene.getPhysicsEngine()?.getPhysicsPluginName()).toBe('HavokPlugin');
    } finally {
        scene.dispose();
        engine.dispose();
    }
});

function prepareCar(scene: Scene, plugin: HavokPlugin): VehiclePhysics {
    const palette: Palette = new Palette(scene);
    const wall: Mesh = palette.box([20, 3, 0.5], [0, 0.6, 20], '#313131');
    new PhysicsAggregate(wall, PhysicsShapeType.BOX, { mass: 0 }, scene);
    const local: Mesh = buildCar(palette, 'pulse');
    const other: Mesh = buildCar(palette, 'vector');
    other.position.set(-3, 0.6, 8);
    const car: VehiclePhysics = new VehiclePhysics(local, plugin, 'pulse');
    return car;
}
test('Машина проходит сквозь соперника, упирается в борт и может повернуть', async (): Promise<void> => {
    const resolve: NodeJS.RequireResolve = createRequire(import.meta.url).resolve;
    const wasmBinary: ArrayBuffer = Uint8Array.from(
        readFileSync(resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm')),
    ).buffer;
    const plugin: HavokPlugin = new HavokPlugin(false, await HavokPhysics({ wasmBinary }));
    const engine: NullEngine = new NullEngine();
    const scene: Scene = new Scene(engine);
    scene.enablePhysics(Vector3.Zero(), plugin);
    try {
        const car: VehiclePhysics = prepareCar(scene, plugin);
        car.place({ x: -3, z: 0, yaw: 0, speed: 0 });
        for (let i: number = 0; i < 180; i++) {
            car.advance({ gas: 1, steer: 0, brake: false });
            scene.getPhysicsEngine()?._step(1 / 60);
        }
        expect(car.pose().x).toBeCloseTo(-3, 1);
        expect(car.pose().z).toBeGreaterThan(16);
        expect(car.pose().z).toBeLessThan(18.5);
        car.place({ x: 0, z: 0, yaw: 0, speed: 12 });
        for (let i: number = 0; i < 30; i++) {
            car.advance({ gas: 1, steer: 1, brake: false });
            scene.getPhysicsEngine()?._step(1 / 60);
        }
        expect(car.yaw).toBeGreaterThan(0.2);
    } finally {
        scene.dispose();
        engine.dispose();
    }
});
