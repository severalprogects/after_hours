import { existsSync, readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { resourceSchema, type Resource } from '@after-hours/content';

const MAX_FILE_SIZE: number = 25 * 1024 * 1024;

function validateFile(directory: string, file: string): void {
    const path: string = join(directory, file);
    if (!lstatSync(path).isFile()) {
        throw new Error('Ожидался файл ' + path);
    }
    const size: number = lstatSync(path).size;
    if (size === 0 || size > MAX_FILE_SIZE) {
        throw new Error('Некорректный размер файла ' + path);
    }
}

function checkDirectory(directory: string, kind: 'car' | 'track', id: string): void {
    if (!lstatSync(directory).isDirectory()) {
        throw new Error('Ожидался каталог ' + directory);
    }
    const manifest: string = join(directory, kind + '.json');
    validateFile(directory, kind + '.json');
    const data: unknown = JSON.parse(readFileSync(manifest, 'utf8'));
    const resource: Resource = resourceSchema.parse(data);
    if (id !== resource.id) {
        throw new Error('Идентификатор не совпадает с каталогом ' + directory);
    }
    validateFile(directory, resource.preview);
    const required: string[] =
        kind === 'car'
            ? ['model.glb']
            : [
                  'environment.glb',
                  'collision.glb',
                  'spawn_points.json',
                  'checkpoints.json',
                  'lighting.json',
              ];
    for (const file of required) {
        validateFile(directory, file);
    }
}

/** Проверяет комплектность добавленных ресурсов до сборки. */
export function validateAssets(root: string): void {
    const kinds: ('car' | 'track')[] = ['car', 'track'];
    for (const kind of kinds) {
        const path: string = join(root, kind + 's');
        if (!existsSync(path)) {
            continue;
        }
        for (const id of readdirSync(path)) {
            if (id === '.gitkeep' || id === '.DS_Store') {
                continue;
            }
            try {
                checkDirectory(join(path, id), kind, id);
            } catch (error: unknown) {
                throw new Error('Ошибка ресурса ' + join(path, id), { cause: error });
            }
        }
    }
}
if (import.meta.main) {
    validateAssets('assets');
}
