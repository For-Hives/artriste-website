import { afterEach, describe, expect, it, vi } from 'vitest'
import { load } from './+layout'

const RECORDS = [
	{ id: 'aaaaaaaaaaaaaaa', name: 'Aquarium', price: 1089 },
	{ id: 'bbbbbbbbbbbbbbb', name: 'Le Jardin Secret', price: 3400 },
]

/** A PocketBase that answers after `delay` ms and, like the real fetch, rejects when the request is aborted. */
function slowPocketBase(delay: number) {
	return vi.fn(
		(_url: RequestInfo | URL, init?: RequestInit) =>
			new Promise<Response>((resolve, reject) => {
				const timer = setTimeout(
					() =>
						resolve(
							Response.json({
								page: 1,
								perPage: 200,
								totalItems: RECORDS.length,
								totalPages: 1,
								items: RECORDS,
							})
						),
					delay
				)
				init?.signal?.addEventListener('abort', () => {
					clearTimeout(timer)
					reject(new DOMException('This operation was aborted', 'AbortError'))
				})
			})
	)
}

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('layout load', () => {
	it('gives every visitor the artworks when several pages are rendered at the same time', async () => {
		const fetchMock = slowPocketBase(20)
		vi.stubGlobal('fetch', fetchMock)
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

		const results = await Promise.all(Array.from({ length: 8 }, () => load()))

		expect(results.map(result => result.oeuvres.length)).toEqual(
			Array(8).fill(RECORDS.length)
		)
		expect(fetchMock).toHaveBeenCalledTimes(8)
		expect(consoleError).not.toHaveBeenCalled()
	})

	it('returns an empty list, without throwing, when PocketBase does not answer', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.reject(new TypeError('fetch failed')))
		)
		vi.spyOn(console, 'error').mockImplementation(() => {})

		await expect(load()).resolves.toEqual({ oeuvres: [] })
	})
})
