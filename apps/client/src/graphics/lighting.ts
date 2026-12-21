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
    result.updateSamplingMode(1);
    return result;
}

/** Создаёт сумеречное небо, свет и воздушную перспективу. */
export function lighting(scene: Scene): void {
    const sky: Layer = new Layer('sky', null, scene, true);
    sky.texture = texture(scene, 'night', (context: CanvasRenderingContext2D): void => {
        const gradient: CanvasGradient = context.createLinearGradient(0, 0, 0, 330);
        gradient.addColorStop(0, '#020419');
        gradient.addColorStop(0.48, '#142369');
        gradient.addColorStop(0.76, '#5941a9');
        gradient.addColorStop(1, '#6845b5');
        context.fillStyle = gradient;
        context.fillRect(0, 0, 512, 512);
        const light: CanvasGradient = context.createRadialGradient(292, 85, 2, 292, 85, 45);
        light.addColorStop(0, '#ffffff');
        light.addColorStop(0.3, '#daeaff');
        light.addColorStop(0.34, '#7b92ff8a');
        light.addColorStop(1, '#5577ff00');
        context.fillStyle = light;
        context.fillRect(238, 32, 108, 110);
        context.fillStyle = '#fff7';
        for (let i: number = 0; i < 145; i++) {
            context.fillRect((171 * i) % 512, (i * i * 79) % 185, 0.75, 0.65);
        }
        horizon(context);
    });
    lightStreet(scene);
}

function horizon(ctx: CanvasRenderingContext2D): void {
    for (let x: number = 0; x < 512; x += 8) {
        const top: number = 182 + Math.round(34 * Math.sin(x * 0.47));
        ctx.fillStyle = '#101944';
        ctx.fillRect(x, top, 9, 120);
        ctx.fillStyle = '#5f6ec6';
        ctx.fillRect(x, top, 7, 1);
        if (x % 24 === 0) {
            ctx.fillRect(x + 3, top - 11, 1, 11);
        }
        for (let y: number = top + 4; y < 246; y += 4) {
            if (Math.sin(x + y * 41) > 0.67) {
                ctx.fillRect(x + 1, y, 2, 1);
            }
        }
    }
}

function lightStreet(scene: Scene): void {
    const ambient: HemisphericLight = new HemisphericLight('night', new Vector3(0, 1, 0), scene);
    ambient.diffuse = Color3.FromHexString('#c2caff');
    ambient.groundColor = Color3.FromHexString('#4842a3');
    ambient.intensity = 0.92;
    const key: DirectionalLight = new DirectionalLight(
        'street',
        new Vector3(-0.7, -1, 0.35),
        scene,
    );
    key.diffuse = Color3.FromHexString('#c6d9ff');
    key.intensity = 1.05;
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = Color3.FromHexString('#233a85');
    scene.fogDensity = 0.005;
}

function reflections(ctx: CanvasRenderingContext2D): void {
    const ink: string[] = ['#7440ff', '#7595ff', '#b4d2ff', '#16ffa3', '#97bcff'];
    for (let i: number = 0; i < 5; i++) {
        const x: number = [52, 100, 219, 423, 470][i] ?? 0;
        ctx.fillStyle = ink[i] ?? '#9badff';
        for (let row: number = 0; row < 125; row++) {
            const noise: number = Math.sin(row * 34 + i * 50);
            const span: number = 0.5 + Math.sin(row * 0.05 + i) * 0.45;
            ctx.globalAlpha = span * (noise > 0.5 ? 0.69 : 0.12);
            ctx.fillRect(
                x + Math.round(noise * 7),
                row * 4,
                Math.round(1 + span * (i === 2 ? 5 : 16)),
                2 + (row % 2),
            );
        }
    }
    ctx.globalAlpha = 1;
}

/** Отражения неоновых ограждений и разметка на повторяемом участке асфальта. */
export function asphalt(context: CanvasRenderingContext2D): void {
    const road: CanvasGradient = context.createLinearGradient(0, 0, 512, 0);
    road.addColorStop(0, '#3a3782');
    road.addColorStop(0.21, '#0d153b');
    road.addColorStop(0.5, '#1b2452');
    road.addColorStop(0.8, '#11173f');
    road.addColorStop(1, '#17487b');
    context.fillStyle = road;
    context.fillRect(0, 0, 512, 512);
    for (let i: number = 0; i < 13000; i++) {
        context.fillStyle = i % 2 ? '#ffffff0c' : '#00000017';
        context.fillRect((i * 127) % 512, (i * i * 13 + i * 83) % 509, 1 + (i % 3), 2 + (i % 8));
    }
    reflections(context);
    context.fillStyle = '#dee9ff';
    for (const x of [18, 489]) {
        context.fillRect(x, 0, 5, 512);
    }
    context.fillStyle = '#c9cedb99';
    for (const x of [155, 353]) {
        context.fillRect(x, 0, 4, 114);
        context.fillRect(x, 256, 4, 114);
    }
    for (let i: number = 0; i < 8; i++) {
        context.fillStyle = i % 2 ? '#0e142b' : '#826efa';
        context.fillRect(0, i * 64, 14, 64);
        context.fillStyle = i % 2 ? '#0e142b' : '#4cffc1';
        context.fillRect(498, i * 64, 14, 64);
    }
}
