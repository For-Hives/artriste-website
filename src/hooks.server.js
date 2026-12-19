// Security headers for every response rendered by SvelteKit (pages, endpoints, errors).
// Files that adapter-node serves straight from the build (/_app/immutable, /resources, favicons) do not go through here.
const SECURITY_HEADERS = {
	// HTTPS only for a year. No includeSubDomains: other subdomains are not this app's to decide.
	'Strict-Transport-Security': 'max-age=31536000',
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	// The site is never meant to be displayed inside another site (clickjacking on the checkout).
	'X-Frame-Options': 'DENY',
	'Content-Security-Policy': "frame-ancestors 'none'",
}

/** @type {import('@sveltejs/kit').Handle} */
export async function handle({ event, resolve }) {
	const response = await resolve(event)

	for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
		response.headers.set(name, value)
	}

	return response
}
