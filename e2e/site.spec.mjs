// Browser test: opens every page of the built site in Chromium, at desktop and mobile
// sizes, then walks from the home page to an artwork.
//
//   pnpm build && pnpm test:e2e
//
// Nothing leaves the machine: see the `page` fixture below. Not covered: the real
// PocketBase, and visual defects beyond a missing or broken stylesheet.
import { test as base, expect } from '@playwright/test'
import { OEUVRES, RECORDS } from '../scripts/smoke/pocketbase.mjs'

const API = 'https://api.artriste.cc'
const RECORDS_PATH = '/api/collections/oeuvre/records'
const FILES = `${API}/api/files/`
const NAMES = OEUVRES.map(oeuvre => oeuvre.name)
const IMAGE_PATHS = OEUVRES.map(
	oeuvre => `/api/files/${oeuvre.collectionId}/${oeuvre.id}/${oeuvre.image}`
)
// Third parties loaded by src/app.html: answered with an empty file.
const EMPTY = {
	'https://fonts.googleapis.com': 'text/css',
	'https://fonts.gstatic.com': 'font/woff2',
	'https://umami.wadefade.fr': 'text/javascript',
}

/** Every test fails on a console error, an exception or an unexpected outgoing request. */
const test = base.extend({
	page: async ({ page, baseURL }, use) => {
		const problems = []

		page.on('console', message => {
			if (message.type() === 'error') {
				problems.push(`console: ${message.text()} (${message.location().url})`)
			}
		})
		page.on('pageerror', error => problems.push(`exception: ${error.message}`))

		await page.route(
			url => url.origin !== baseURL,
			route => {
				const url = new URL(route.request().url())
				const headers = { 'access-control-allow-origin': '*' }

				if (url.origin === API && url.pathname === RECORDS_PATH) {
					return route.fulfill({ headers, json: RECORDS })
				}
				// Only the exact address of an image is served: a badly built one is a 404.
				if (url.origin === API && IMAGE_PATHS.includes(url.pathname)) {
					return route.fulfill({ headers, path: 'static/favicon.webp' })
				}
				if (url.origin === API) {
					problems.push(`unknown API address: ${url.href}`)
					return route.fulfill({ headers, status: 404, body: '' })
				}
				if (url.origin in EMPTY) {
					return route.fulfill({
						headers,
						contentType: EMPTY[url.origin],
						body: '',
					})
				}
				problems.push(`unexpected outgoing request: ${url.href}`)
				return route.abort()
			}
		)

		await use(page)
		expect(problems, 'errors seen by the browser').toEqual([])
	},
})

/** Opens a page and waits for the artworks that the browser asks for by itself. */
async function open(page, path) {
	const records = page.waitForResponse(
		response => new URL(response.url()).pathname === RECORDS_PATH
	)
	const response = await page.goto(path)
	expect(response.status()).toBe(200)
	await records
	// Hydration starts after that answer: leave it the time to fail.
	await page.waitForLoadState('networkidle')
}

/** Every image of the page is really displayed, and `count` of them come from PocketBase. */
async function expectImages(page, count) {
	await expect(page.locator(`img[src^="${FILES}"]`)).toHaveCount(count)
	await expect
		.poll(() =>
			page
				.locator('img')
				.evaluateAll(images =>
					images.filter(image => image.naturalWidth === 0).map(i => i.src)
				)
		)
		.toEqual([])
}

for (const { path, heading, images } of [
	// The home page shows the current artwork (twice, for its effect) and the next one.
	{ path: '/', heading: "Collection exclusive d'œuvres d'art", images: 3 },
	{ path: '/galerie', heading: 'Forêt Enchantée', images: 3 },
	{ path: '/detail/Aquarium', heading: 'Aquarium', images: 1 },
	{ path: '/qui-sommes-nous', heading: "Communauté d'artistes", images: 0 },
]) {
	test(`page ${path}`, async ({ page }) => {
		await open(page, path)
		await expect(
			page.getByRole('heading', { name: heading }).first()
		).toBeVisible()
		await expectImages(page, images)
	})
}

// Texts stay visible without a stylesheet, so the tests above can pass on an unstyled
// page. A few computed styles, from both parts of src/app.scss: its own rules
// (background, font) and the Tailwind utilities (layout).
for (const { path, block, display } of [
	{ path: '/', block: 'main', display: 'flex' },
	{ path: '/galerie', block: 'main > div', display: 'grid' },
	{ path: '/qui-sommes-nous', block: 'main', display: 'flex' },
]) {
	test(`styles of ${path}`, async ({ page }) => {
		await open(page, path)
		const body = page.locator('body')
		await expect(body).toHaveCSS('background-image', /linear-gradient/)
		await expect(body).toHaveCSS('font-family', /Bitter/)
		await expect(page.locator(block)).toHaveCSS('display', display)
	})
}

test('from the home page to an artwork', async ({ page, viewport }) => {
	await open(page, '/')

	// The server renders "Artriste": an artwork name proves that the browser took over.
	const title = page.locator('#title, #mobile-title').filter({ visible: true })
	const anArtwork = new RegExp(NAMES.join('|'))
	await expect(title).toHaveText(anArtwork)
	await expectImages(page, 3)

	// The carousel moves every 5 seconds. Which artwork comes first does not matter.
	const first = (await title.textContent()).trim()
	await expect(title).not.toHaveText(first, { timeout: 10_000 })
	await expect(title).toHaveText(anArtwork)

	// Lost if the browser reloads the page: links also work without JavaScript.
	await page.evaluate(() => (window.sameDocument = true))

	if (viewport.width < 1536) await page.locator('#burger-container').click()
	await page
		.locator('#navigation')
		.getByRole('link', { name: 'Galerie', exact: true })
		.click()
	await expect(page).toHaveURL('/galerie')
	await expectImages(page, 3)

	await page.getByRole('link', { name: 'Aquarium' }).click()
	await expect(page).toHaveURL('/detail/Aquarium')
	await expect(
		page.getByRole('heading', { level: 1, name: 'Aquarium' })
	).toBeVisible()
	await expectImages(page, 1)
	expect(await page.evaluate(() => window.sameDocument)).toBe(true)
})
