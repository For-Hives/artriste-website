// Smoke test: starts the built app the way production does (`node build/index.js`)
// and checks that the main pages answer 200 with the expected content.
//
//   pnpm build && pnpm test:smoke
//
// The artworks come from a local stand-in for PocketBase (three records below):
// nothing is read from production. Not covered: the JavaScript that runs in the
// browser and the real PocketBase.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SIMULTANEOUS_VISITORS = 8
const SECURITY_HEADERS = [
	'strict-transport-security',
	'x-content-type-options',
	'referrer-policy',
	'x-frame-options',
	'content-security-policy',
]

const OEUVRES = [
	{ id: 'smoke0000000001', name: 'Aquarium', price: 1089, date: '2024-03-01' },
	{
		id: 'smoke0000000002',
		name: "L'Aube sur les montagnes",
		price: 1400,
		date: '2023-06-15',
	},
	{
		id: 'smoke0000000003',
		name: 'Forêt Enchantée',
		price: 950,
		date: '2022-11-30',
	},
].map(oeuvre => ({
	...oeuvre,
	collectionId: 'smokecollection',
	collectionName: 'oeuvre',
	description: `<p>Description de ${oeuvre.name}, écrite pour le test de fumée.</p>`,
	author: 'Artiste de test',
	date: `${oeuvre.date} 00:00:00.000Z`,
	image: 'image.webp',
	created: '2024-01-01 00:00:00.000Z',
	updated: '2024-01-01 00:00:00.000Z',
}))

const failures = []
let checks = 0

function check(condition, message) {
	checks++
	if (!condition) failures.push(message)
}

/** Svelte escapes quotes and ampersands in the HTML it renders. */
function decode(html) {
	return html
		.replaceAll('&#39;', "'")
		.replaceAll('&quot;', '"')
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&amp;', '&')
}

function listen(server) {
	return new Promise((resolve, reject) => {
		server.once('error', reject)
		server.listen(0, '127.0.0.1', () => resolve(server.address().port))
	})
}

async function freePort() {
	const server = createServer()
	const port = await listen(server)
	await new Promise(resolve => server.close(resolve))
	return port
}

// --- Stand-in for PocketBase -------------------------------------------------

let pocketbaseRequests = 0
const pocketbase = createServer((request, response) => {
	const url = new URL(request.url, 'http://localhost')
	if (url.pathname !== '/api/collections/oeuvre/records') {
		response.writeHead(404, { 'content-type': 'application/json' })
		response.end(
			JSON.stringify({ status: 404, message: 'Not found', data: {} })
		)
		return
	}
	pocketbaseRequests++
	// A short delay, like the real API over the network: requests made by
	// simultaneous visitors overlap, which is what used to break the pages.
	setTimeout(() => {
		response.writeHead(200, { 'content-type': 'application/json' })
		response.end(
			JSON.stringify({
				page: 1,
				perPage: 200,
				totalItems: OEUVRES.length,
				totalPages: 1,
				items: OEUVRES,
			})
		)
	}, 50)
})

// --- The app -----------------------------------------------------------------

if (!existsSync(ROOT + 'build/index.js')) {
	console.error('build/index.js not found: run `pnpm build` first.')
	process.exit(1)
}

const pocketbasePort = await listen(pocketbase)
const port = await freePort()
const origin = `http://127.0.0.1:${port}`

let logs = ''
const app = spawn(
	process.execPath,
	[
		'--import',
		pathToFileURL(ROOT + 'scripts/smoke/redirect-pocketbase.mjs').href,
		'build/index.js',
	],
	{
		cwd: ROOT,
		env: {
			...process.env,
			NODE_ENV: 'production',
			HOST: '127.0.0.1',
			PORT: String(port),
			SMOKE_POCKETBASE_URL: `http://127.0.0.1:${pocketbasePort}`,
		},
		stdio: ['ignore', 'pipe', 'pipe'],
	}
)
app.stdout.on('data', chunk => (logs += chunk))
app.stderr.on('data', chunk => (logs += chunk))
const exited = new Promise(resolve => app.once('exit', resolve))

async function waitUntilUp() {
	for (let attempt = 0; attempt < 100; attempt++) {
		if (app.exitCode !== null) throw new Error('the app stopped while starting')
		try {
			const response = await fetch(origin + '/api/health')
			await response.arrayBuffer()
			return
		} catch {
			await new Promise(resolve => setTimeout(resolve, 100))
		}
	}
	throw new Error('the app did not answer within 10 seconds')
}

async function get(path) {
	const response = await fetch(origin + path, { redirect: 'manual' })
	return {
		status: response.status,
		headers: response.headers,
		body: await response.text(),
	}
}

/** A page: expected status, HTML, expected and forbidden texts, and a stylesheet that is really served. */
async function page(path, { status = 200, contains = [], excludes = [] } = {}) {
	const response = await get(path)
	const html = decode(response.body)

	check(
		response.status === status,
		`${path}: status ${response.status}, expected ${status}`
	)
	check(
		(response.headers.get('content-type') ?? '').includes('text/html'),
		`${path}: not an HTML page`
	)
	for (const text of contains) {
		check(html.includes(text), `${path}: "${text}" not found in the page`)
	}
	for (const text of excludes) {
		check(!html.includes(text), `${path}: "${text}" should not be in the page`)
	}
	for (const header of SECURITY_HEADERS) {
		check(response.headers.has(header), `${path}: header ${header} is missing`)
	}

	const stylesheet = html.match(/<link href="([^"]+\.css)" rel="stylesheet">/)
	check(stylesheet !== null, `${path}: no stylesheet linked in the HTML`)
	if (stylesheet) {
		const css = await get(new URL(stylesheet[1], origin + path).pathname)
		check(
			css.status === 200 && css.body.length > 1000,
			`${path}: stylesheet ${stylesheet[1]} answers ${css.status}`
		)
	}

	return html
}

try {
	await waitUntilUp()

	// Health route: answers without PocketBase.
	const health = await get('/api/health')
	check(health.status === 200, `/api/health: status ${health.status}`)
	check(
		health.body === '{"status":"ok"}',
		`/api/health: unexpected body ${health.body}`
	)
	check(pocketbaseRequests === 0, '/api/health: PocketBase was called')

	// The site is kept as an archive: nothing can be bought any more.
	const NO_PURCHASE = ['Acheter', '/checkout', 'button-cart', 'add_to_cart']

	await page('/', {
		contains: ["Collection exclusive d'œuvres d'art uniques.", 'Artriste'],
		excludes: NO_PURCHASE,
	})

	const galerie = await page('/galerie', {
		contains: OEUVRES.flatMap(oeuvre => [
			oeuvre.name,
			`href="/detail/${oeuvre.name}"`,
		]),
	})
	check(
		galerie.split('href="/detail/').length - 1 === OEUVRES.length,
		`/galerie: expected ${OEUVRES.length} artworks`
	)

	for (const oeuvre of OEUVRES) {
		await page('/detail/' + encodeURIComponent(oeuvre.name), {
			contains: [
				oeuvre.name,
				`${oeuvre.price} €`,
				`Description de ${oeuvre.name}`,
			],
			excludes: NO_PURCHASE,
		})
	}

	await page('/qui-sommes-nous', {
		contains: ["Communauté d'artistes et d'artisans"],
	})
	// An unknown artwork is a 404, not a server error.
	await page('/detail/' + encodeURIComponent('Œuvre inconnue'), { status: 404 })

	// The purchase pages and the payment route are gone.
	for (const path of [
		'/checkout',
		'/checkout?oeuvre=' + OEUVRES[0].id,
		'/checkout/success',
	]) {
		await page(path, { status: 404 })
	}
	const intent = await fetch(origin + '/checkout/intent', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ id: OEUVRES[0].id }),
	})
	const intentBody = await intent.text()
	check(
		intent.status === 404,
		`POST /checkout/intent: status ${intent.status}, expected 404 (${intentBody})`
	)

	// Several visitors at the same time: every one of them gets the artwork.
	const path = '/detail/' + encodeURIComponent(OEUVRES[0].name)
	const statuses = await Promise.all(
		Array.from({ length: SIMULTANEOUS_VISITORS }, () =>
			get(path).then(response => response.status)
		)
	)
	check(
		statuses.every(status => status === 200),
		`${SIMULTANEOUS_VISITORS} simultaneous visitors on ${path}: statuses ${statuses.join(', ')}`
	)

	check(pocketbaseRequests > 0, 'the app never asked the stand-in for artworks')
	check(
		!/error|unexpected outgoing request/i.test(logs),
		'the server logged an error:\n' + logs.trim()
	)

	// Like a deployment that replaces the container: the server stops on SIGTERM.
	app.kill('SIGTERM')
	let timer
	const stopped = await Promise.race([
		exited.then(() => true),
		new Promise(resolve => {
			timer = setTimeout(() => resolve(false), 10_000)
		}),
	])
	clearTimeout(timer)
	check(stopped, 'the server was still running 10 seconds after SIGTERM')
} catch (error) {
	failures.push(`${error.message}\n${logs.trim()}`)
} finally {
	if (app.exitCode === null && app.signalCode === null) app.kill('SIGKILL')
	pocketbase.close()
}

if (failures.length > 0) {
	console.error(`Smoke test failed (${failures.length} of ${checks} checks):`)
	for (const failure of failures) console.error(' - ' + failure)
	process.exit(1)
}

console.log(`Smoke test passed (${checks} checks).`)
process.exit(0)
