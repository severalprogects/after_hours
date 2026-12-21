import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        projects: [
            { test: { name: 'unit', include: ['{apps,packages,tools}/**/*.unit.test.ts'] } },
            {
                test: {
                    name: 'integration',
                    include: ['{apps/client,packages,tools}/**/*.integration.test.ts'],
                },
            },
            {
                plugins: [
                    cloudflareTest({
                        wrangler: { configPath: './apps/server/wrangler.json' },
                        remoteBindings: false,
                        miniflare: { compatibilityFlags: ['nodejs_compat'] },
                    }),
                ],
                test: { name: 'worker', include: ['apps/server/**/*.integration.test.ts'] },
            },
        ],
        coverage: {
            provider: 'istanbul',
            reporter: ['text', 'html', 'json-summary'],
            include: ['apps/*/src/**/*.ts', 'packages/*/src/**/*.ts', 'tools/**/*.ts'],
            exclude: ['**/*.test.ts', '**/*.d.ts'],
        },
    },
});
