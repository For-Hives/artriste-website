// Local stand-in for PocketBase, shared by the smoke test and the browser test:
// three artworks and the only route the app calls. The caller starts it with listen().
import { createServer } from 'node:http'

export const OEUVRES = [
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

/** What PocketBase answers for the list of artworks. */
export const RECORDS = {
	page: 1,
	perPage: 200,
	totalItems: OEUVRES.length,
	totalPages: 1,
	items: OEUVRES,
}

let requests = 0

/** Number of times the list of artworks was asked for. */
export const requestCount = () => requests

export const pocketbase = createServer((request, response) => {
	const url = new URL(request.url, 'http://localhost')
	if (url.pathname !== '/api/collections/oeuvre/records') {
		response.writeHead(404, { 'content-type': 'application/json' })
		response.end(
			JSON.stringify({ status: 404, message: 'Not found', data: {} })
		)
		return
	}
	requests++
	// A short delay, like the real API over the network: requests made by
	// simultaneous visitors overlap, which is what used to break the pages.
	setTimeout(() => {
		response.writeHead(200, { 'content-type': 'application/json' })
		response.end(JSON.stringify(RECORDS))
	}, 50)
})
