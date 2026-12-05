/* GET /api/shop-status → staat de testomgeving goed?
 *
 * Controleert de schakelaar, de database en de Mollie-testsleutel, en geeft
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

async function checkMollie() {
  try {
    const res = await fetch('https://api.mollie.com/v2/methods', {
      headers: { Authorization: `Bearer ${mollieTestKey()}` },
    })
    if (!res.ok) return { ok: false, error: `Mollie antwoordde met ${res.status}` }
    const data = await res.json()
    return { ok: true, testMode: true, methods: (data?._embedded?.methods || []).map((m) => m.id) }
  } catch (err) {
    return { ok: false, error: String(err?.message || err).slice(0, 200) }
  }
}

export default async function handler(req, res) {
  if (!requireShop(res)) return
  const cfg = shopConfig()
  const [database, mollie] = await Promise.all([checkDatabase(), checkMollie()])
  const body = {
    env: cfg.env,
    shopEnabled: cfg.enabled,
    database,
    mollie: cfg.mollieLiveKey ? { ok: false, error: 'Live-sleutel gevonden; in de testomgeving hoort alleen test_' } : mollie,
    ready: database.ok && mollie.ok && !cfg.mollieLiveKey,
  }
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body, null, 2))
}
