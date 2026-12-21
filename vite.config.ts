import adapter from '@sveltejs/adapter-node'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
	// SvelteKit 3 no longer reads svelte.config.js: its options go to the plugin.
	// No preprocessor: Svelte 5 reads the TypeScript of the components by itself
	// and no component has a <style lang="scss"> block.
	plugins: [sveltekit({ adapter: adapter({ out: 'build' }) })],
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}'],
	},
})
