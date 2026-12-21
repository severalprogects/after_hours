/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/core/Physics/physicsEngineComponent.js';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import HavokPhysics from '@babylonjs/havok';
import { expect, test } from 'vitest';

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
