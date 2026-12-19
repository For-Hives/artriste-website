// Loaded with `node --import` in front of the built server, by the smoke test only.
// The app reads its artworks from https://api.artriste.cc: here those requests go to
// the local stand-in started by smoke.mjs, and any other outgoing request is refused,
// so that the test never depends on the network or on production.
const PRODUCTION_API = 'https://api.artriste.cc'
const target = process.env.SMOKE_POCKETBASE_URL

if (!target) {
	throw new Error('SMOKE_POCKETBASE_URL is not set')
}

const realFetch = globalThis.fetch

globalThis.fetch = (input, init) => {
	const url =
		typeof input === 'string'
			? input
			: input instanceof URL
				? input.href
				: input.url

	if (url.startsWith(PRODUCTION_API + '/')) {
		return realFetch(target + url.slice(PRODUCTION_API.length), init)
	}

	return Promise.reject(
		new Error(`smoke test: unexpected outgoing request to ${url}`)
	)
}
