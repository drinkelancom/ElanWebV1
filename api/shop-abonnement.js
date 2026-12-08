/* "Mijn abonnement" voor de klant, met de geheime sleutel uit de link.
 *
 * GET  /api/shop-abonnement?t=…  → abonnement, adres en leveringen
 * POST /api/shop-abonnement      → { t, actie: overslaan | pauzeren | hervatten
 *                                    | frequentie | opzeggen | adres, frequentie?, reden?, adres? }
 *
 * Een nieuw adres geldt voor de volgende leveringen; een levering die al is
 * aangemaakt houdt het oude adres.
 *
 * Er is (nog) geen klantlogin: wie de link heeft, kan het abonnement beheren.
 * Straks komt de link in de bevestigingsmail (fase 3).
 */

import { requireShop, sendJson, readJson, debugDetail } from './_shop.js'
import { getSql } from './_db.js'
import { wijzig } from './_subscriptions.js'

const validToken = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{30,40}$/.test(t)

async function load(sql, token) {
  const [s] = await sql`
    SELECT s.id, s.frequency, s.status, s.next_delivery, s.price_cents, s.quantity, s.created_at, s.started_at,
           s.ship_name, s.ship_street, s.ship_house_number, s.ship_house_addition, s.ship_postcode, s.ship_city,
           p.name AS product_name, c.first_name, c.email
    FROM subscriptions s
    JOIN products p ON p.slug = s.product
    JOIN customers c ON c.id = s.customer_id
    WHERE s.manage_token = ${token} AND s.status <> 'nieuw'`
  if (!s) return null
  const leveringen = await sql`
    SELECT number, status, created_at, total_cents FROM orders
    WHERE subscription_id = ${s.id}::uuid AND status <> 'geannuleerd'
    ORDER BY created_at DESC LIMIT 24`
  const { id, ...rest } = s
  return { id, data: { ...rest, leveringen } }
}

export default async function handler(req, res) {
  if (!requireShop(res)) return
  const sql = getSql()
  try {
    if (req.method === 'GET') {
      const t = req.query?.t ?? new URL(req.url, 'http://x').searchParams.get('t')
      if (!validToken(t)) return sendJson(res, 400, { error: 'Ongeldige link' })
      const found = await load(sql, t)
      return found ? sendJson(res, 200, found.data) : sendJson(res, 404, { error: 'Abonnement niet gevonden' })
    }
    if (req.method === 'POST') {
      const body = readJson(req)
      if (!validToken(body.t)) return sendJson(res, 400, { error: 'Ongeldige link' })
      const found = await load(sql, body.t)
      if (!found) return sendJson(res, 404, { error: 'Abonnement niet gevonden' })
      const r = await wijzig(sql, found.id, body.actie, 'klant', { frequentie: body.frequentie, reden: body.reden, adres: body.adres })
      if (!r.ok) return sendJson(res, r.fields ? 400 : 409, { error: r.error, fields: r.fields })
      return sendJson(res, 200, (await load(sql, body.t)).data)
    }
    sendJson(res, 405, { error: 'Alleen GET of POST' })
  } catch (err) {
    console.error('shop-abonnement', err)
    sendJson(res, 500, { error: 'Er ging iets mis, probeer het opnieuw', ...debugDetail(err) })
  }
}
