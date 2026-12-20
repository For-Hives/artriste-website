import { browser } from '$app/environment'
import PocketBase from 'pocketbase'
import type { Oeuvre } from '../interfaces/oeuvre'
import { oeuvres } from '../utils/store'

async function get_datas(): Promise<Oeuvre[]> {
	// One client per load. On the server this module is shared by every visitor:
	// a single client there cancels a pending request as soon as another visitor
	// asks for the same list (PocketBase "auto cancellation"), and the cancelled
	// visitor got an empty list, so a 404 on a valid artwork.
	const pb = new PocketBase('https://api.artriste.cc')

	return await pb.collection('oeuvre').getFullList(200 /* batch size */, {
		sort: '-created',
		requestKey: null,
	})
}

/** @type {import("./$types").LayoutLoad} */
export async function load() {
	let records: Oeuvre[] = []

	try {
		records = await get_datas()
	} catch (error) {
		console.error('Error loading oeuvres:', error)
		// Keep an empty array on error to prevent crash
	}

	// The store is only for the browser (home page). On the server it would be
	// shared between visitors: pages rendered there read `data.oeuvres` instead.
	if (browser) {
		oeuvres.set(records)
	}

	return {
		oeuvres: records,
	}
}
