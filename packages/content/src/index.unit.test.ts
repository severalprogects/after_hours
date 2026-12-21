import { expect, test } from 'vitest';
import { resourceSchema, type Resource } from './index';

test('Идентификатор ресурса и путь превью не выходят из каталога', (): void => {
    const resource: Resource = { id: 'night_run', name: 'Вечер', preview: 'preview.webp' };
    expect(resourceSchema.parse(resource)).toEqual(resource);
    for (const change of [
        { id: '../car' },
        { id: 'My_Car' },
        { id: 'car__2' },
        { name: ' ' },
        { preview: '../file.webp' },
    ]) {
        expect(resourceSchema.safeParse({ ...resource, ...change }).success).toBe(false);
    }
});
