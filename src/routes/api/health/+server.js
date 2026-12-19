import { json } from '@sveltejs/kit'

// Liveness probe for the deployment health check (Coolify) and for the CI smoke test.
// Answers as soon as the server accepts requests: no call to PocketBase or Stripe, no detail about the app.
/** @type {import('./$types').RequestHandler} */
export function GET() {
	return json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } })
}
