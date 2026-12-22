// Started by Playwright: the production build (`build/index.js`), with the local
// stand-in for PocketBase in place of https://api.artriste.cc.
import { pocketbase } from '../scripts/smoke/pocketbase.mjs'

const POCKETBASE_PORT = 41731

await new Promise((resolve, reject) => {
	pocketbase.once('error', reject)
	pocketbase.listen(POCKETBASE_PORT, '127.0.0.1', resolve)
})

process.env.NODE_ENV = 'production'
process.env.SMOKE_POCKETBASE_URL = `http://127.0.0.1:${POCKETBASE_PORT}`

// In this order, once the variables are set: both modules read them when they load.
await import('../scripts/smoke/redirect-pocketbase.mjs')
await import('../build/index.js')
