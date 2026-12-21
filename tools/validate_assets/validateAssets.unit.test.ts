import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, test } from 'vitest';
import { validateAssets } from './validateAssets';

test('Для новой машины проверяются идентификатор и обязательные файлы', (): void => {
    const root: string = mkdtempSync(join(tmpdir(), 'after-hours-'));
    const path: string = join(root, 'cars', 'test_gt');
    try {
        mkdirSync(path, { recursive: true });
        const manifest: string = join(path, 'car.json');
        const resource: Record<string, string> = {
            id: 'test_gt',
            name: 'GT',
            preview: 'preview.webp',
        };
        writeFileSync(manifest, JSON.stringify(resource));
        writeFileSync(join(path, 'preview.webp'), 'preview');
        expect((): void => validateAssets(root)).toThrow(/test_gt/);
        writeFileSync(join(path, 'model.glb'), 'model');
        expect((): void => validateAssets(root)).not.toThrow();
        writeFileSync(manifest, JSON.stringify({ ...resource, id: 'other_gt' }));
        expect((): void => validateAssets(root)).toThrow(/test_gt/);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
