import { error } from '@sveltejs/kit'

/** @type {import("./$types").PageLoad} */
export async function load({ params, parent }) {
	const { oeuvres } = await parent()
	const oeuvre = oeuvres.find(oeuvre => oeuvre.name === params.slug)

	if (oeuvre === undefined) {
		error(404, 'Oeuvre not found')
	}

	return {
		oeuvre: oeuvre,
	}
}
