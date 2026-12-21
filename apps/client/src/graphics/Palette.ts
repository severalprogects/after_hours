import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';

export type Triple = [number, number, number];

/** Переиспользует материалы в пределах одной сцены. Начальный плюс обозначает подсветку. */
export class Palette {
    public readonly scene: Scene;
    private readonly cache: Map<string, StandardMaterial> = new Map();
    public constructor(scene: Scene) {
        this.scene = scene;
    }

    /** Создаёт один материал на цвет и вид освещения. */
    public paint(color: string): StandardMaterial {
        const previous: StandardMaterial | undefined = this.cache.get(color);
        if (previous) {
            return previous;
        }
        const material: StandardMaterial = new StandardMaterial(color, this.scene);
        const rgb: Color3 = Color3.FromHexString(color.replace('+', ''));
        material.diffuseColor = rgb;
        material.specularColor = new Color3(0.24, 0.26, 0.42);
        if (color.startsWith('+')) {
            material.disableLighting = true;
            material.emissiveColor = rgb;
        }
        this.cache.set(color, material);
        return material;
    }

    /** Размеры и положение задаются в метрах. */
    public box(size: Triple, position: Triple, color: string): Mesh {
        const mesh: Mesh = CreateBox(
            'box',
            { width: size[0], height: size[1], depth: size[2] },
            this.scene,
        );
        mesh.position.set(...position);
        mesh.material = this.paint(color);
        return mesh;
    }
}

/** Объединяет неподвижные детали одного материала после приведения к общим координатам. */
export function combine(meshes: Mesh[]): Mesh[] {
    const groups: Map<number, Mesh[]> = new Map();
    for (const mesh of meshes) {
        const key: number = mesh.material?.uniqueId ?? 0;
        const group: Mesh[] = groups.get(key) ?? [];
        group.push(mesh);
        groups.set(key, group);
    }
    const merged: Mesh[] = [];
    for (const group of groups.values()) {
        const mesh: Mesh | null = Mesh.MergeMeshes(group, true, true);
        if (mesh) {
            merged.push(mesh);
        }
    }
    return merged;
}
