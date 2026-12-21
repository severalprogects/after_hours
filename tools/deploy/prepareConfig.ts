import { readFileSync, writeFileSync } from 'node:fs';

const target: string | undefined = process.argv[2];
if (target !== 'staging' && target !== 'production') {
    throw new Error('Требуется целевое окружение.');
}
const hostname: string = process.env.STAGING_HOST ?? '';
const staging: boolean = target === 'staging';
if (staging && !/^([a-z0-9-]+\.)+[a-z]{2,}$/u.test(hostname)) {
    throw new Error('Для Staging требуется имя хоста, защищённого Cloudflare Access.');
}
const settings: Record<string, unknown> = JSON.parse(
    readFileSync('apps/server/wrangler.json', 'utf8'),
);
const config: Record<string, unknown> = {
    ...settings,
    name: 'after-hours-' + target,
    main: 'server/index.js',
    workers_dev: !staging,
    preview_urls: false,
    routes: staging ? [{ pattern: hostname, custom_domain: true }] : [],
    assets: { directory: 'client', run_worker_first: ['/api/*'] },
};
writeFileSync('dist/wrangler.json', JSON.stringify(config, null, 4) + '\n');
