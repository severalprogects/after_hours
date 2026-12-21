import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import type { CarId } from '@after-hours/shared';
import { combine, type Palette, type Triple } from '../graphics/Palette';

type Section = [number, number, number, number, number];

function shell(palette: Palette, rings: Section[], color: string): Mesh {
    const mesh: Mesh = new Mesh('body', palette.scene);
    const positions: number[] = [];
    const indices: number[] = [];
    for (const [y, w, back, front, cut] of rings) {
        positions.push(-w + cut, y, back, w - cut, y, back);
        positions.push(w, y, back + cut, w, y, front - cut);
        positions.push(w - cut, y, front, -w + cut, y, front);
        positions.push(-w, y, front - cut, -w, y, back + cut);
    }
    for (let i: number = 8; i < positions.length / 3; i++) {
        const j: number = i % 8 === 7 ? i - 7 : i + 1;
        indices.push(i - 8, i, j, j, j - 8, i - 8);
    }
    const top: number = positions.length / 3 - 8;
    for (let i: number = 1; i < 7; i++) {
        indices.push(top, top + i + 1, top + i);
    }
    const data: VertexData = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    data.positions = positions;
    data.uvs = new Float32Array((positions.length / 3) * 2);
    data.indices = indices;
    data.normals = normals;
    data.applyToMesh(mesh);
    mesh.material = palette.paint(color);
    mesh.material.backFaceCulling = false;
    return mesh;
}

function wheel(palette: Palette, position: Triple): Mesh[] {
    const pieces: Mesh[] = [];
    for (const rim of [false, true]) {
        const part: Mesh = CreateCylinder(
            'wheel',
            { diameter: rim ? 0.43 : 0.674, height: rim ? 0.304 : 0.29, tessellation: 22 },
            palette.scene,
        );
        part.rotation.z = Math.PI / 2;
        part.position.set(...position);
        part.material = palette.paint(rim ? '#9295aa' : '#080813');
        pieces.push(part);
    }
    return pieces;
}

function bodywork(palette: Palette, paint: string, coupe: boolean): Mesh[] {
    return [
        shell(
            palette,
            [
                [-0.45, 0.92, -2.19, 2.19, 0.23],
                [-0.14, 1.01, -2.23, 2.19, 0.21],
                [0.21, 0.965, -2.17, 2.02, 0.19],
                [0.3, 0.89, -2, 1.88, 0.22],
            ],
            paint,
        ),
        shell(
            palette,
            [
                [0.29, 0.88, -1.66, 1.05, 0.17],
                [coupe ? 0.77 : 0.88, 0.67, -0.88, 0.36, 0.16],
            ],
            '#10162f',
        ),
        palette.box([1.31, 0.052, 1.14], [0, coupe ? 0.78 : 0.89, -0.25], paint),
        palette.box([1.69, 0.27, 0.08], [0, 0.04, -2.204], '#170f20'),
        palette.box([1.8, 0.12, 0.22], [0, -0.38, -2.16], '#12111b'),
        palette.box([0.4, 0.16, 0.065], [0, -0.182, -2.253], '+#e2e7f6'),
        palette.box([1.56, 0.032, 0.013], [0, 0.07, -2.249], '+#ff2335'),
    ];
}
function trim(palette: Palette, body: Mesh[], paint: string): void {
    for (const side of [-1, 1]) {
        body.push(
            ...wheel(palette, [side * 0.89, -0.25, 1.41]),
            ...wheel(palette, [side * 0.89, -0.25, -1.42]),
        );
        body.push(
            palette.box([0.53, 0.125, 0.1], [0.57 * side, 0.04, -2.228], '+#fe374d'),
            palette.box([0.43, 0.036, 0.02], [0.58 * side, 0.055, -2.284], '+#fff7f6'),
            palette.box([0.48, 0.11, 0.13], [0.55 * side, 0.065, 2.105], '+#baffff'),
            palette.box([0.22, 0.096, 0.18], [0.99 * side, 0.33, 0.43], paint),
            palette.box([0.16, 0.103, 0.19], [0.64 * side, -0.344, -2.21], '#838596'),
        );
    }
}
/** Временные кузова для проверки габаритов, камеры и движения по трассе. */
export function buildCar(palette: Palette, car: CarId): Mesh {
    const coupe: boolean = car === 'pulse';
    const paint: string = coupe ? '#434eea' : '#13c99e';
    const root: Mesh = palette.box([1.93, 1.1, 4.34], [0, 0.6, 0], '#131321');
    root.isVisible = false;
    const body: Mesh[] = bodywork(palette, paint, coupe);
    body.push(palette.box([2.1, 0.012, 4.43], [0, -0.57, 0], '+#09091c'));
    trim(palette, body, paint);
    if (coupe) {
        body.push(palette.box([1.94, 0.07, 0.32], [0, 0.47, -1.95], '#171527'));
        for (const x of [-0.64, 0.64]) {
            body.push(palette.box([0.065, 0.19, 0.16], [x, 0.36, -1.93], '#171527'));
        }
    }
    for (const mesh of combine(body)) {
        mesh.parent = root;
    }
    return root;
}
