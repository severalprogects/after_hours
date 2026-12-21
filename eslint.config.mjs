import tseslint from 'typescript-eslint';

const limits = { skipBlankLines: true, skipComments: true };
export default tseslint.config(
    { ignores: ['**/dist/**', '**/.wrangler/**', '**/coverage/**', '**/.local-tools/**'] },
    ...tseslint.configs.recommended,
    {
        files: ['**/*.ts'],
        rules: {
            curly: 'error',
            'no-console': 'error',
            'no-var': 'error',
            'prefer-const': 'error',
            'max-params': ['warn', 3],
            'max-depth': ['warn', 3],
            complexity: ['warn', 10],
            'max-lines': ['warn', { ...limits, max: 300 }],
            'max-lines-per-function': ['warn', { ...limits, max: 30 }],
            '@typescript-eslint/explicit-function-return-type': [
                'error',
                {
                    allowExpressions: false,
                    allowTypedFunctionExpressions: false,
                    allowHigherOrderFunctions: false,
                },
            ],
            '@typescript-eslint/explicit-member-accessibility': [
                'error',
                { accessibility: 'explicit' },
            ],
            '@typescript-eslint/typedef': [
                'error',
                {
                    variableDeclaration: true,
                    parameter: true,
                    arrowParameter: true,
                    memberVariableDeclaration: true,
                    propertyDeclaration: true,
                },
            ],
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/consistent-type-imports': [
                'error',
                { fixStyle: 'inline-type-imports' },
            ],
            '@typescript-eslint/naming-convention': [
                'error',
                { selector: 'typeLike', format: ['PascalCase'] },
                { selector: 'variable', format: ['camelCase', 'UPPER_CASE'] },
                {
                    selector: ['function', 'method', 'parameter'],
                    format: ['camelCase'],
                    leadingUnderscore: 'allow',
                },
            ],
        },
    },
);
