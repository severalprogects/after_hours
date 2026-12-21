import { readFileSync, writeFileSync } from 'node:fs';

const sources: string[] = [
    'LICENSE',
    'node_modules/zod/LICENSE',
    'node_modules/@babylonjs/core/license.md',
    'node_modules/@babylonjs/core/NOTICE.md',
    'node_modules/@babylonjs/loaders/license.md',
    'node_modules/@babylonjs/havok/LICENSE',
];
const sections: string[] = sources.map(
    (path: string): string => path + '\n\n' + readFileSync(path, 'utf8').trim(),
);
writeFileSync('dist/client/THIRD_PARTY_NOTICES.txt', sections.join('\n\n') + '\n');
