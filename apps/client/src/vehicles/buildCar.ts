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
            { diameter: rim ? 0.49 : 0.716, height: rim ? 0.35 : 0.34, tessellation: 22 },
            palette.scene,
        );
        part.rotation.z = Math.PI / 2;
        part.position.set(...position);
        part.material = palette.paint(rim ? '#16184b' : '#030416');
        pieces.push(part);
    }
    spokes(palette, position, pieces);
    return pieces;
}

function spokes(palette: Palette, position: Triple, pieces: Mesh[]): void {
    const side: number = Math.sign(position[0]);
    for (let i: number = 0; i < 5; i++) {
        const spoke: Mesh = palette.box(
            [0.03, 0.405, 0.036],
            [position[0] + 0.18 * side, position[1], position[2]],
            '+#9fafff',
        );
        spoke.rotation.x = i * Math.PI * 0.2;
        pieces.push(spoke);
    }
    pieces.push(
        palette.box(
            [0.04, 0.12, 0.12],
            [position[0] + 0.2 * side, position[1], position[2]],
            '#061033',
        ),
    );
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
            '#030924',
        ),
        palette.box([1.31, 0.052, 1.14], [0, coupe ? 0.78 : 0.89, -0.25], paint),
        palette.box([1.69, 0.27, 0.08], [0, 0.04, -2.204], '#170f20'),
        palette.box([1.8, 0.12, 0.22], [0, -0.38, -2.16], '#12111b'),
        palette.box([0.4, 0.16, 0.065], [0, -0.182, -2.253], '+#e2e7f6'),
        palette.box([1.56, 0.032, 0.013], [0, 0.07, -2.249], '+#6852dc'),
    ];
}
function trim(palette: Palette, body: Mesh[], paint: string): void {
    for (const side of [-1, 1]) {
        body.push(
            ...wheel(palette, [side * 0.89, -0.25, 1.41]),
            ...wheel(palette, [side * 0.89, -0.25, -1.42]),
        );
        body.push(
            palette.box([0.53, 0.125, 0.1], [0.57 * side, 0.04, -2.228], '+#928cff'),
            palette.box([0.43, 0.036, 0.02], [0.58 * side, 0.055, -2.284], '+#ffffff'),
            palette.box([0.48, 0.11, 0.13], [0.55 * side, 0.065, 2.105], '+#baffff'),
            palette.box([0.22, 0.096, 0.18], [0.99 * side, 0.33, 0.43], paint),
            palette.box([0.16, 0.103, 0.19], [0.64 * side, -0.344, -2.21], '#838596'),
        );
    }
}
function details(p: Palette, parts: Mesh[], coupe: boolean): void {
    const edge: string = coupe ? '+#697cff' : '+#b283ff';
    const roof: number = coupe ? 0.81 : 0.92;
    parts.push(
        p.box([1.55, 0.027, 0.045], [0, 0.26, -2.09], edge),
        p.box([1.72, 0.032, 0.06], [0, -0.117, -2.25], edge),
        p.box([1.3, 0.022, 0.05], [0, roof, -0.808], '+#bccaff'),
        p.box([1.47, 0.17, 0.14], [0, -0.21, 2.2], '#050a22'),
        p.box([1.92, 0.025, 0.06], [0, coupe ? 0.579 : 0.43, -2.03], edge),
    );
    if (!coupe) {
        parts.push(p.box([1.86, 0.12, 0.32], [0, 0.366, -1.98], '#38186b'));
    }
    for (const side of [-1, 1]) {
        for (const n of [0.46, 0.61, 0.76]) {
            parts.push(p.box([0.12, 0.053, 0.02], [n * side, 0.01, -2.29], '+#edf4ff'));
        }
        parts.push(
            p.box([0.028, 0.05, 3.42], [side * 0.99, 0.12, -0.06], edge),
            p.box([0.08, 0.09, 1.98], [side * 0.991, -0.39, 0], edge),
            p.box([0.12, 0.085, 0.13], [side * 0.65, -0.21, 2.26], '+#e5edff'),
            p.box([0.032, 0.033, 1.04], [side * 0.658, roof, -0.26], edge),
            p.box([0.12, 0.17, 0.45], [side * 0.52, 0.22, 1.6], '#141539'),
        );
    }
}

/** Временные кузова для проверки габаритов, камеры и движения по трассе. */
export function buildCar(palette: Palette, car: CarId): Mesh {
    const coupe: boolean = car === 'pulse';
    const paint: string = coupe ? '#253aae' : '#6732bd';
    const root: Mesh = palette.box([1.93, 1.1, 4.34], [0, 0.6, 0], '#131321');
    root.isVisible = false;
    const body: Mesh[] = bodywork(palette, paint, coupe);
    body.push(palette.box([2.1, 0.012, 4.43], [0, -0.57, 0], '+#09091c'));
    trim(palette, body, paint);
    details(palette, body, coupe);
    if (coupe) {
        body.push(palette.box([1.94, 0.07, 0.32], [0, 0.54, -1.95], '#24288a'));
        for (const x of [-0.64, 0.64]) {
            body.push(palette.box([0.065, 0.26, 0.16], [x, 0.4, -1.93], '#171527'));
        }
    }
    for (const mesh of combine(body)) {
        mesh.parent = root;
    }
    return root;
}
