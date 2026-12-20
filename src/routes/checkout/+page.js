export const prerender = false

import { error } from '@sveltejs/kit'

/** @type {import("./$types").PageLoad} */
export async function load({ url, parent }) {
	const { oeuvres } = await parent()
	const id = url.searchParams.get('oeuvre')
	const oeuvre = oeuvres.find(oeuvre => oeuvre.id === id)

	if (oeuvre === undefined) {
		error(404, 'Oeuvre not found')
	}

	return {
		oeuvre: oeuvre,
	}
}
