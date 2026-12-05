/* Gedeelde instellingen en veiligheidsgrenzen van de webshop.
 *
 * De shop staat alleen aan als SHOP_ENABLED=true én het geen productie is.
 * Productie is hier hard uitgezet: live gaan vraagt een bewuste
 * codewijziging, niet alleen een variabele in Vercel.
 *
 * Environment variables (alleen op de preview van de branch `webshop`):
 *   SHOP_ENABLED           — 'true' zet de shop-endpoints aan
 *   SHOP_PREVIEW_PASSWORD  — wachtwoord voor de hele preview (middleware.js)
 *   DATABASE_URL           — Postgres-testdatabase (Neon via Vercel)
 *   PAYMENT_PROVIDER       — leeg = 'nep': een nagebootste betaalpagina, geen
 *                            account nodig. Later 'mollie' of 'stripe'.
 *   MOLLIE_API_KEY         — alleen nodig bij 'mollie'; alleen testsleutels (test_)
 *   VITE_SHOP_ENABLED      — 'true' toont de testbalk en later de winkelwagen
 */

export function shopConfig() {
  const env = process.env.VERCEL_ENV || 'development'
  const mollieKey = process.env.MOLLIE_API_KEY || ''
  return {
    env,
    paymentProvider: process.env.PAYMENT_PROVIDER || 'nep',
    enabled: process.env.SHOP_ENABLED === 'true' && env !== 'production',
    hasDatabase: Boolean(process.env.DATABASE_URL),
    hasMollieKey: Boolean(mollieKey),
    mollieTestKey: mollieKey.startsWith('test_'),
    mollieLiveKey: mollieKey.startsWith('live_'),
  }
}

/* Geeft de Mollie-sleutel alleen terug als het een testsleutel is. Een
   live-sleutel in de testomgeving is een fout, geen keuze. */
export function mollieTestKey() {
  const key = process.env.MOLLIE_API_KEY || ''
  if (!key.startsWith('test_')) {
    throw new Error('MOLLIE_API_KEY ontbreekt of is geen testsleutel (test_...)')
  }
  return key
}

/* Voor elk shop-endpoint: false betekent dat er al een 404 is verstuurd. */
export function requireShop(res) {
  if (shopConfig().enabled) return true
  sendJson(res, 404, { error: 'Niet gevonden' })
  return false
}

export function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

export function readJson(req) {
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body) } catch { return {} }
  }
  return req.body || {}
}

/* De echte foutmelding, alleen in de testomgeving (nooit in productie). */
export function debugDetail(err) {
  if (!shopConfig().enabled) return {}
  return { detail: String(err?.message || err).replace(/postgres(ql)?:\/\/\S+/g, '[url]').slice(0, 300) }
}
