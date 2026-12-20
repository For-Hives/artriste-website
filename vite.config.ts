import { sveltekit } from '@sveltejs/kit/vite'
import { VERSION as SVELTE_VERSION } from 'svelte/compiler'
import { defaultClientConditions, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// SvelteKit 2 recognises Svelte 4 by reading the source text of `onMount`.
// In the server build that text is reprinted as `function onMount() {\n}`,
// the check misses it and the Svelte 5 code path runs:
// "ReferenceError: $state is not defined" (sveltejs/kit#17425, not fixed in 2.x).
// Accept whitespace in the check. Remove this plugin when moving to Svelte 5.
function svelte4LegacyCheck(): Plugin {
	const strict = String.raw`/function \w+\(\) \{\}/`
	const tolerant = String.raw`/function \w+\(\)\s*\{\s*\}/`

	return {
		name: 'sveltekit-svelte4-legacy-check',
		enforce: 'pre',
		transform(code, id) {
			if (!SVELTE_VERSION.startsWith('4.')) return null
			if (!id.includes('/@sveltejs/kit/src/runtime/client/state.svelte.js'))
				return null
			if (!code.includes(strict)) {
				this.error(
					'svelte4LegacyCheck: the legacy check of @sveltejs/kit changed, review this plugin in vite.config.ts'
				)
			}
			return { code: code.replace(strict, tolerant), map: null }
		},
	}
}

export default defineConfig({
	plugins: [svelte4LegacyCheck(), sveltekit()],
	// @sveltejs/vite-plugin-svelte 3 sets `resolve.conditions: ['svelte']`. Since Vite 6 that
	// list replaces Vite's default conditions instead of adding to them: without 'browser',
	// the client build takes the server code of svelte and @sveltejs/kit (the build stops on
	// hooks.server.js). Add the defaults back, as Vite 5 did.
	// Remove when moving to Svelte 5 and vite-plugin-svelte 5 or later, which does it itself.
	resolve: {
		conditions: [...defaultClientConditions],
	},
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}'],
	},
})
