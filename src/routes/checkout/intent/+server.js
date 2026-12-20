import { json } from '@sveltejs/kit'
import Stripe from 'stripe'
import { SECRET_STRIPE_KEY } from '$env/static/private'

import PocketBase from 'pocketbase'

const pb = new PocketBase('https://api.artriste.cc')

const stripe = new Stripe(SECRET_STRIPE_KEY, {
	apiVersion: '2022-11-15',
})

// Devise du site : elle n'est jamais lue dans la requête.
const CURRENCY = 'eur'

// Identifiant d'un enregistrement PocketBase : 15 caractères, minuscules et chiffres.
const RECORD_ID = /^[a-z0-9]{15}$/

/**
 * Prépare le paiement d'une œuvre.
 *
 * Seul `id` est lu dans le corps de la requête. La page envoie aussi `amount`,
 * `currency` et `description` : ils sont ignorés. Le prix et le nom sont relus
 * dans PocketBase, la devise est fixée ici.
 */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
export async function POST({ request }) {
	let data
	try {
		data = await request.json()
	} catch {
		return json({ error: 'Requête illisible' }, { status: 400 })
	}

	const id = data && typeof data === 'object' ? data.id : undefined
	if (typeof id !== 'string' || !RECORD_ID.test(id)) {
		return json({ error: 'Œuvre inconnue' }, { status: 400 })
	}

	let oeuvre
	try {
		// `requestKey: null` : sans lui, le client partagé annule la requête d'un
		// visiteur quand un autre demande la même œuvre au même moment.
		oeuvre = await pb.collection('oeuvre').getOne(id, { requestKey: null })
	} catch (error) {
		if (error?.status === 404) {
			return json({ error: 'Œuvre inconnue' }, { status: 400 })
		}
		console.error('[checkout] PocketBase injoignable :', error)
		return json(
			{ error: 'Le paiement ne peut pas être préparé pour le moment.' },
			{ status: 502 }
		)
	}

	const price = Number(oeuvre.price)
	if (!Number.isFinite(price) || price <= 0) {
		return json({ error: 'Œuvre sans prix' }, { status: 400 })
	}

	const paymentIntent = await stripe.paymentIntents.create({
		amount: Math.round(price * 100),
		currency: CURRENCY,
		description: String(oeuvre.name ?? '').slice(0, 200),
		metadata: { oeuvre_id: oeuvre.id },
		payment_method_types: ['card'],
	})

	return json({
		clientSecret: paymentIntent.client_secret,
	})
}
