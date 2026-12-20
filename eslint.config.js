import js from '@eslint/js'
import tsPlugin from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'
import prettier from 'eslint-config-prettier'
import svelte from 'eslint-plugin-svelte'
import globals from 'globals'

/** @type {import('eslint').Linter.Config[]} */
export default [
	{
		ignores: ['build/', '.svelte-kit/', 'node_modules/', 'static/', '**/*.cjs'],
	},
	js.configs.recommended,
	...tsPlugin.configs['flat/recommended'],
	...svelte.configs['flat/recommended'],
	prettier,
	...svelte.configs['flat/prettier'],
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
		},
	},
	{
		files: ['**/*.svelte'],
		languageOptions: {
			parserOptions: { parser: tsParser },
		},
		rules: {
			// Compile errors fail the lint. Compiler warnings (a11y hints on existing
			// markup) are left to `pnpm check`, which prints them without failing.
			'svelte/valid-compile': ['error', { ignoreWarnings: true }],
			// Known and listed in the security audit: descriptions come from PocketBase
			// as HTML. Shown as a warning until they are sanitised.
			'svelte/no-at-html-tags': 'warn',
		},
	},
	{
		// Unused variables that were already there when the lint was put back in CI.
		// Remove a file from this list when it is cleaned up.
		files: [
			'src/routes/+page.svelte',
			'src/routes/checkout/success/+page.svelte',
			'src/routes/checkout/intent/+server.js',
		],
		rules: {
			'@typescript-eslint/no-unused-vars': 'warn',
		},
	},
]
