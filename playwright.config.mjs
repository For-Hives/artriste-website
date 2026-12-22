import { defineConfig } from '@playwright/test'

const PORT = 41730
const origin = `http://127.0.0.1:${PORT}`

export default defineConfig({
	testDir: 'e2e',
	workers: 1,
	// No retry: a test that passes the second time hides a real failure.
	retries: 0,
	forbidOnly: Boolean(process.env.CI),
	reporter: 'list',
	use: { browserName: 'chromium', baseURL: origin },
	projects: [
		// The desktop menu only shows from 1536 px (Tailwind `2xl`).
		{ name: 'bureau', use: { viewport: { width: 1600, height: 900 } } },
		{ name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
	],
	webServer: {
		command: 'node e2e/serve.mjs',
		url: origin + '/api/health',
		env: { HOST: '127.0.0.1', PORT: String(PORT) },
		reuseExistingServer: false,
	},
})
