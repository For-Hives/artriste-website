import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Aucun appel réel à Stripe : le client est remplacé, et la clé est factice.
const { createIntent } = vi.hoisted(() => ({ createIntent: vi.fn() }))

vi.mock('$env/static/private', () => ({
	SECRET_STRIPE_KEY: 'sk_test_factice',
}))
vi.mock('stripe', () => ({
	default: class {
		paymentIntents = { create: createIntent }
	},
}))

const { POST } = await import('./+server.js')

const API = 'https://api.artriste.cc/api/collections/oeuvre/records/'
const OEUVRE = {
	id: 'abcdefghij12345',
	collectionId: 'vcvy9ct7vq07r20',
	collectionName: 'oeuvre',
	name: 'Les lumières',
	price: 950,
}

/** PocketBase remplacé : seule l'œuvre OEUVRE existe, toute autre adresse est refusée. */
function pocketBase(record = OEUVRE) {
	return vi.fn(async (/** @type {RequestInfo | URL} */ input) => {
		const url = String(input instanceof Request ? input.url : input)
		if (!url.startsWith(API)) {
			throw new Error('requête inattendue vers ' + url)
		}
		const id = new URL(url).pathname.slice(new URL(API).pathname.length)
		if (id === record.id) return Response.json(record)
		return Response.json(
			{
				status: 404,
				message: "The requested resource wasn't found.",
				data: {},
			},
			{ status: 404 }
		)
	})
}

/** La requête telle que la page /checkout l'envoie. */
function request(body) {
	return new Request('http://localhost/checkout/intent', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body),
	})
}

async function post(body) {
	const response = await POST({ request: request(body) })
	return { status: response.status, body: await response.json() }
}

beforeEach(() => {
	createIntent.mockReset()
	createIntent.mockResolvedValue({ client_secret: 'pi_123_secret_456' })
})

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('POST /checkout/intent', () => {
	it('prend le prix, la devise et le nom dans PocketBase, pas dans la requête', async () => {
		const fetchMock = pocketBase()
		vi.stubGlobal('fetch', fetchMock)

		const result = await post({
			amount: 1,
			currency: 'usd',
			id: OEUVRE.id,
			description: 'falsifié',
		})

		expect(result).toEqual({
			status: 200,
			body: { clientSecret: 'pi_123_secret_456' },
		})
		expect(createIntent).toHaveBeenCalledTimes(1)
		expect(createIntent).toHaveBeenCalledWith({
			amount: 95_000,
			currency: 'eur',
			description: 'Les lumières',
			metadata: { oeuvre_id: OEUVRE.id },
			payment_method_types: ['card'],
		})
		expect(String(fetchMock.mock.calls[0][0])).toContain(API + OEUVRE.id)
	})

	it('accepte le corps envoyé aujourd’hui par la page, devise imposée en euros', async () => {
		vi.stubGlobal('fetch', pocketBase())

		const result = await post({
			amount: OEUVRE.price,
			currency: 'eur',
			id: OEUVRE.id,
			description: OEUVRE.name,
		})

		expect(result.status).toBe(200)
		expect(createIntent.mock.calls[0][0]).toMatchObject({
			amount: 95_000,
			currency: 'eur',
		})
	})

	it('impose l’euro même sans devise dans la requête', async () => {
		vi.stubGlobal('fetch', pocketBase())

		expect((await post({ id: OEUVRE.id })).status).toBe(200)
		expect(createIntent.mock.calls[0][0].currency).toBe('eur')
	})

	it('refuse une œuvre inconnue (400), sans créer de paiement', async () => {
		vi.stubGlobal('fetch', pocketBase())

		const result = await post({ id: 'zzzzzzzzzzzzzzz', amount: 1 })

		expect(result).toEqual({ status: 400, body: { error: 'Œuvre inconnue' } })
		expect(createIntent).not.toHaveBeenCalled()
	})

	it('refuse un identifiant mal formé ou absent sans interroger PocketBase', async () => {
		const fetchMock = pocketBase()
		vi.stubGlobal('fetch', fetchMock)

		for (const body of [
			{ id: '../admin' },
			{ id: 'abcdefghij12345?expand=x' },
			{ id: 42 },
			{ amount: 950, currency: 'eur' },
			null,
		]) {
			expect((await post(body)).status).toBe(400)
		}
		expect((await post('pas du json')).status).toBe(400)
		expect(fetchMock).not.toHaveBeenCalled()
		expect(createIntent).not.toHaveBeenCalled()
	})

	it('refuse une œuvre sans prix valable (400)', async () => {
		for (const price of [0, -10, null, 'abc']) {
			vi.stubGlobal('fetch', pocketBase({ ...OEUVRE, price }))
			const result = await post({ id: OEUVRE.id, amount: 950 })
			expect(result.status).toBe(400)
		}
		expect(createIntent).not.toHaveBeenCalled()
	})

	it('répond 502, sans créer de paiement, quand PocketBase ne répond pas', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.reject(new TypeError('fetch failed')))
		)
		vi.spyOn(console, 'error').mockImplementation(() => {})

		expect((await post({ id: OEUVRE.id })).status).toBe(502)
		expect(createIntent).not.toHaveBeenCalled()
	})

	it('trouve l’œuvre pour chaque acheteur quand plusieurs arrivent ensemble', async () => {
		const fetchMock = vi.fn(
			(
				/** @type {RequestInfo | URL} */ _input,
				/** @type {RequestInit} */ init
			) =>
				new Promise((resolve, reject) => {
					const timer = setTimeout(() => resolve(Response.json(OEUVRE)), 20)
					init?.signal?.addEventListener('abort', () => {
						clearTimeout(timer)
						reject(new DOMException('This operation was aborted', 'AbortError'))
					})
				})
		)
		vi.stubGlobal('fetch', fetchMock)
		vi.spyOn(console, 'error').mockImplementation(() => {})

		const results = await Promise.all(
			Array.from({ length: 4 }, () => post({ id: OEUVRE.id }))
		)

		expect(results.map(result => result.status)).toEqual([200, 200, 200, 200])
		expect(createIntent).toHaveBeenCalledTimes(4)
	})
})
