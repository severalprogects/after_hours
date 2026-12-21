import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { TrackId, Pose } from '@after-hours/shared';
import { TRACK_HALF_WIDTH, lane } from '@after-hours/game-rules';
import { combine, type Palette } from '../graphics/Palette';
import { asphalt, texture, lighting } from '../graphics/lighting';

const SEGMENTS: number = 96;

function road(palette: Palette, track: TrackId): void {
    const positions: number[] = [];
    const indices: number[] = [];
    const uvs: number[] = [];
    for (let index: number = 0; index <= SEGMENTS; index++) {
        for (const side of [-1, 1]) {
            const p: Pose = lane(track, index / SEGMENTS, side * TRACK_HALF_WIDTH);
            positions.push(p.x, 0, p.z);
            uvs.push((side + 1) / 2, index / 2);
        }
        const i: number = index * 2;
        if (i > 0) {
            indices.push(i - 2, i - 1, i, i - 1, i + 1, i);
        }
    }
    const data: VertexData = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    data.indices = indices;
    data.positions = positions;
    data.normals = normals;
    data.uvs = uvs;
    const mesh: Mesh = new Mesh('asphalt', palette.scene);
    data.applyToMesh(mesh);
    mesh.material = roadMaterial(palette);
}

function roadMaterial(palette: Palette): StandardMaterial {
    const material: StandardMaterial = palette.paint('+#ffffff');
    material.backFaceCulling = false;
    material.emissiveColor.set(0, 0, 0);
    const surface: Texture = texture(palette.scene, 'asphalt', asphalt);
    surface.wrapV = Texture.WRAP_ADDRESSMODE;
    surface.updateSamplingMode(Texture.NEAREST_NEAREST_MIPLINEAR);
    material.emissiveTexture = surface;
    return material;
}

function rails(palette: Palette, track: TrackId, parts: Mesh[]): void {
    for (const side of [-1, 1]) {
        for (let i: number = 0; i < SEGMENTS; i++) {
            const a: Pose = lane(track, i / SEGMENTS, side * TRACK_HALF_WIDTH);
            const b: Pose = lane(track, (i + 1) / SEGMENTS, side * TRACK_HALF_WIDTH);
            const length: number = Math.hypot(a.x - b.x, a.z - b.z) + 0.14;
            const x: number = (a.x + b.x) / 2;
            const z: number = (a.z + b.z) / 2;
            const angle: number = Math.atan2(b.x - a.x, b.z - a.z);
            const barrier: Mesh = palette.box([0.45, 2.6, length], [x, 0.6, z], '#181527');
            barrier.rotation.y = angle;
            barrier.isVisible = false;
            new PhysicsAggregate(
                barrier,
                PhysicsShapeType.BOX,
                { mass: 0, friction: 0, restitution: 0.04 },
                palette.scene,
            );
            const wall: Mesh = palette.box([0.46, 1.13, length], [x, 0.565, z], '#202337');
            const strip: Mesh = palette.box(
                [0.49, 0.105, length],
                [x, 1.05, z],
                side < 0 ? '+#9180ff' : '+#44ffbd',
            );
            wall.rotation.y = angle;
            strip.rotation.y = angle;
            parts.push(wall, strip);
        }
    }
}

function windowsMaterial(palette: Palette): StandardMaterial {
    const windows: StandardMaterial = palette.paint('+#fefeff');
    windows.emissiveColor.set(0, 0, 0);
    windows.emissiveTexture = texture(
        palette.scene,
        'windows',
        (context: CanvasRenderingContext2D): void => {
            context.fillStyle = '#060c26';
            context.fillRect(0, 0, 512, 512);
            for (let y: number = 0; y < 24; y++) {
                for (let x: number = 0; x < 14; x++) {
                    const n: number = Math.sin(x * 31 + y * 71 + x * y);
                    context.fillStyle =
                        n > 0.982
                            ? '#f6f7ff'
                            : n > 0.89
                              ? '#8ea2fa'
                              : n > 0.74
                                ? '#4350a4'
                                : '#12183b';
                    context.fillRect(x * 37 + 4, y * 22 + 3, 23, 9);
                }
            }
        },
    );
    return windows;
}
function city(palette: Palette, track: TrackId, parts: Mesh[]): void {
    const windows: StandardMaterial = windowsMaterial(palette);
    for (let i: number = 0; i < 90; i++) {
        const p: Pose = lane(track, i / 90, i % 2 ? -29 - (i % 11) * 4 : 29);
        const height: number = 8 + Math.abs(Math.sin(i * 73)) * 48;
        const building: Mesh = palette.box(
            [14, height, 13],
            [p.x, height / 2 - 0.2, p.z],
            '#0d122a',
        );
        building.material = windows;
        building.rotation.y = p.yaw;
        parts.push(building);
        if (i % 4 === 1) {
            parts.push(palette.box([14.2, 0.38, 13.2], [p.x, height, p.z], '+#836dff'));
        }
    }
}

function neon(palette: Palette, label: string, ink: string): StandardMaterial {
    const sign: StandardMaterial = new StandardMaterial(label, palette.scene);
    sign.disableLighting = true;
    sign.emissiveTexture = texture(palette.scene, label, (ctx: CanvasRenderingContext2D): void => {
        ctx.fillStyle = '#030827';
        ctx.fillRect(0, 0, 512, 512);
        ctx.scale(2, 1);
        ctx.lineWidth = 13;
        ctx.shadowColor = ink;
        ctx.shadowBlur = 24;
        ctx.strokeStyle = ink;
        ctx.strokeRect(17, 14, 222, 484);
        ctx.fillStyle = ink;
        ctx.textAlign = 'center';
        ctx.font = '116px Grid, monospace';
        for (let i: number = 0; i < label.length; i++) {
            ctx.fillText(label.charAt(i), 128, 121 + i * 114);
        }
    });
    return sign;
}

function streetLights(palette: Palette, track: TrackId, parts: Mesh[]): void {
    const left: StandardMaterial = neon(palette, track === 'pier' ? 'PIER' : 'WAVE', '#9784ff');
    const right: StandardMaterial = neon(palette, track === 'pier' ? 'CITY' : 'PORT', '#29ffaf');
    for (let i: number = 0; i < 32; i++) {
        for (const side of [-1, 1]) {
            const post: Pose = lane(track, i / 32, side * 10.5);
            const arm: Pose = lane(track, i / 32, side * 8.7);
            parts.push(palette.box([0.19, 7, 0.19], [post.x, 3.5, post.z], '#141729'));
            const lamp: Mesh = palette.box([3.8, 0.18, 0.32], [arm.x, 7, arm.z], '+#eff3ff');
            lamp.rotation.y = arm.yaw;
            parts.push(lamp);
            if (i % 3 === 1) {
                const sign: Mesh = palette.box([1.55, 3.4, 0.22], [post.x, 4, post.z], '#141729');
                sign.material = side < 0 ? left : right;
                sign.rotation.y = post.yaw;
                parts.push(sign);
            }
        }
    }
}

/** Использует одинаковую линию трассы для видимых бортов и статических тел Havok. */
export function buildTrack(palette: Palette, track: TrackId): void {
    lighting(palette.scene);
    road(palette, track);
    const parts: Mesh[] = [];
    rails(palette, track, parts);
    streetLights(palette, track, parts);
    city(palette, track, parts);
    parts.push(palette.box([700, 0.12, 700], [0, -0.15, 0], '#11152b'));
    for (const side of [-1, 1]) {
        parts.push(palette.box([0.44, 7, 0.52], [side * 9.64, 3.5, 0], '#17172b'));
    }
    parts.push(palette.box([20, 0.23, 0.6], [0, 4.5, 0], '+#40ffbc'));
    for (let i: number = 0; i < 38; i++) {
        for (let row: number = 0; row < 2; row++) {
            parts.push(
                palette.box(
                    [0.5, 0.018, 0.5],
                    [i / 2 - 9.25, 0.01, row * 0.5],
                    (i + row) % 2 ? '+#eff6ff' : '+#0f0f18',
                ),
            );
        }
    }
    for (const mesh of combine(parts)) {
        mesh.freezeWorldMatrix();
    }
    buildBanner(palette);
}
function buildBanner(palette: Palette): void {
    const banner: Mesh = palette.box([19.9, 1.45, 0.48], [0, 5.29, 0], '#0d0c21');
    const title: StandardMaterial = palette.paint('+#fffefe');
    title.emissiveColor.set(0, 0, 0);
    title.emissiveTexture = texture(
        palette.scene,
        'title',
        (context: CanvasRenderingContext2D): void => {
            context.fillStyle = '#09091c';
            context.fillRect(0, 0, 512, 512);
            context.fillStyle = '#f6f7ff';
            context.font = 'italic 40px Grid, monospace';
            context.textAlign = 'center';
            context.scale(1, 10);
            context.fillText('START', 256, 40);
            context.fillStyle = '#18ffa3';
            for (const start of [99, 372]) {
                for (let i: number = 0; i < 6; i++) {
                    context.fillRect(start + 14 * (i % 3), 9 + (i % 2) * 15, 13, 14);
                }
            }
        },
    );
    banner.material = title;
}
