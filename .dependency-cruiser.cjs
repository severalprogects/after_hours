const boundary = (from, to) => ({
    name: 'isolate-' + from.replaceAll('/', '-'),
    severity: 'error',
    from: { path: '^' + from + '/' },
    to: { path: '^(' + to + ')/' },
});
module.exports = {
    forbidden: [
        { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
        boundary('apps/client', 'apps/server'),
        boundary('apps/server', 'apps/client'),
        boundary('packages', 'apps'),
        boundary('packages/shared', 'packages/(protocol|content|game_rules)'),
        ...['protocol', 'content', 'game_rules'].map((pkg) =>
            boundary('packages/' + pkg, 'packages/(?!shared/|' + pkg + '/)[^/]+'),
        ),
        {
            name: 'platform-independent-packages',
            severity: 'error',
            from: { path: '^packages/' },
            to: { path: '(^|/)(@babylonjs|@cloudflare)/|^cloudflare:' },
        },
    ],
    options: {
        doNotFollow: { path: 'node_modules' },
        tsConfig: { fileName: 'tsconfig.json' },
        tsPreCompilationDeps: true,
        enhancedResolveOptions: {
            exportsFields: ['exports'],
            conditionNames: ['import', 'default'],
        },
    },
};
