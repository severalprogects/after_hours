import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Layer } from '@babylonjs/core/Layers/layer.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Scene } from '@babylonjs/core/scene.js';

type Painter = (context: CanvasRenderingContext2D) => void;

/** Рисует оригинальные процедурные текстуры при загрузке сцены. */
export function texture(scene: Scene, name: string, paint: Painter): DynamicTexture {
    const canvas: HTMLCanvasElement = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context: CanvasRenderingContext2D | null = canvas.getContext('2d');
    if (!context) {
        throw new Error('Не удалось создать текстуру сцены.');
    }
    const result: DynamicTexture = new DynamicTexture(name, canvas, scene, true);
    paint(context);
    result.update();
    return result;
}

/** Создаёт сумеречное небо, свет и воздушную перспективу. */
export function lighting(scene: Scene): void {
    const sky: Layer = new Layer('sky', null, scene, true);
    sky.texture = texture(scene, 'night', (context: CanvasRenderingContext2D): void => {
        const gradient: CanvasGradient = context.createLinearGradient(0, 0, 0, 330);
        gradient.addColorStop(0, '#070824');
        gradient.addColorStop(0.48, '#362565');
        gradient.addColorStop(0.76, '#9c437b');
        gradient.addColorStop(1, '#ff905f');
        context.fillStyle = gradient;
        context.fillRect(0, 0, 512, 512);
        context.fillStyle = '#fff7';
        for (let i: number = 0; i < 145; i++) {
            context.fillRect((171 * i) % 512, (i * i * 79) % 185, 0.75, 0.65);
        }
    });
    const ambient: HemisphericLight = new HemisphericLight('night', new Vector3(0, 1, 0), scene);
    ambient.diffuse = Color3.FromHexString('#c2caff');
    ambient.groundColor = Color3.FromHexString('#6f539b');
    ambient.intensity = 0.92;
    const key: DirectionalLight = new DirectionalLight(
        'street',
        new Vector3(-0.7, -1, 0.35),
        scene,
    );
    key.diffuse = Color3.FromHexString('#ffd5af');
    key.intensity = 1.05;
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = Color3.FromHexString('#673967');
    scene.fogDensity = 0.005;
}

/** Отражения неоновых ограждений и разметка на повторяемом участке асфальта. */
export function asphalt(context: CanvasRenderingContext2D): void {
    const road: CanvasGradient = context.createLinearGradient(0, 0, 512, 0);
    road.addColorStop(0, '#743057');
    road.addColorStop(0.21, '#202035');
    road.addColorStop(0.5, '#292438');
    road.addColorStop(0.8, '#20223b');
    road.addColorStop(1, '#29597a');
    context.fillStyle = road;
    context.fillRect(0, 0, 512, 512);
    for (let i: number = 0; i < 13000; i++) {
        context.fillStyle = i % 2 ? '#ffffff0c' : '#00000017';
        context.fillRect((i * 127) % 512, (i * i * 13 + i * 83) % 509, 1 + (i % 3), 2 + (i % 8));
    }
    context.fillStyle = '#fff0ca';
    for (const x of [18, 489]) {
        context.fillRect(x, 0, 5, 512);
    }
    context.fillStyle = '#c9cedb99';
    for (const x of [155, 353]) {
        context.fillRect(x, 0, 4, 114);
        context.fillRect(x, 256, 4, 114);
    }
    for (let i: number = 0; i < 8; i++) {
        context.fillStyle = i % 2 ? '#0e142b' : '#fb496d';
        context.fillRect(0, i * 64, 14, 64);
        context.fillStyle = i % 2 ? '#0e142b' : '#35ceff';
        context.fillRect(498, i * 64, 14, 64);
    }
}
