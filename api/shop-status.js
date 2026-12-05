/* GET /api/shop-status → staat de testomgeving goed?
 *
 * Controleert de schakelaar, de database en de betaalprovider, en geeft
 * alleen ja/nee-antwoorden terug: geen sleutels, geen adressen. Werkt alleen
 * als de shop aan staat, dus nooit op www.drinkelan.com.
 */

import { shopConfig, mollieTestKey, requireShop } from './_shop.js'
import { getSql } from './_db.js'

async function checkDatabase() {
  try {
    const sql = getSql()
    const rows = await sql`SELECT slug, sold_online FROM products ORDER BY slug`
    return { ok: true, products: rows.length, onlineProducts: rows.filter((r) => r.sold_online).map((r) => r.slug) }
  } catch (err) {
    const msg = String(err?.message || err)
    if (/relation "products" does not exist/.test(msg)) {
      return { ok: false, error: 'Database bereikbaar, maar het schema staat er nog niet in (npm run db:setup)' }
    }
    return { ok: false, error: msg.replace(/postgres(ql)?:\/\/\S+/g, '[url]').slice(0, 200) }
  }
}

async function checkPayment(cfg) {
  if (cfg.paymentProvider === 'nep') {
    return { ok: true, provider: 'nep', note: 'Nagebootste betaalpagina, geen provider gekozen' }
  }
  if (cfg.paymentProvider !== 'mollie') {
    return { ok: false, provider: cfg.paymentProvider, error: 'Onbekende betaalprovider' }
  }
  if (cfg.mollieLiveKey) {
    return { ok: false, provider: 'mollie', error: 'Live-sleutel gevonden; in de testomgeving hoort alleen test_' }
  }
  return checkMollie()
}

async function checkMollie() {
  try {
    const res = await fetch('https://api.mollie.com/v2/methods', {
      headers: { Authorization: `Bearer ${mollieTestKey()}` },
    })
    if (!res.ok) return { ok: false, error: `Mollie antwoordde met ${res.status}` }
    const data = await res.json()
    return { ok: true, provider: 'mollie', testMode: true, methods: (data?._embedded?.methods || []).map((m) => m.id) }
  } catch (err) {
    return { ok: false, error: String(err?.message || err).slice(0, 200) }
  }
}

export default async function handler(req, res) {
  if (!requireShop(res)) return
  const cfg = shopConfig()
  const [database, payment] = await Promise.all([checkDatabase(), checkPayment(cfg)])
  const body = {
    env: cfg.env,
    shopEnabled: cfg.enabled,
    database,
    payment,
    ready: database.ok && payment.ok,
  }
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body, null, 2))
}
