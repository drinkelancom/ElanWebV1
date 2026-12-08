/* De betaling van een bestelling, op kenmerk (ref).
 *
 * GET  /api/shop-payment?ref=…   → status en samenvatting van de bestelling
 * POST /api/shop-payment         → { ref, outcome: 'paid'|'failed'|'canceled' }
 *
 * POST bestaat alleen voor de nagebootste provider ('nep') en speelt na wat
 * straks de webhook van Mollie of Stripe doet: de betaling afronden, de
 * bestelling op betaald zetten en de voorraad afboeken. Alleen een betaling
 * die nog open staat kan veranderen, dus twee keer klikken boekt niets dubbel.
 *
 * Hoort de bestelling bij een nieuw abonnement, dan wordt dat actief (betaald;
 * volgende levering over een week of maand) of mislukt (niet betaald).
 */

import { requireShop, sendJson, readJson, debugDetail } from './_shop.js'
import { getSql } from './_db.js'

const OUTCOMES = {
  paid: { order: 'betaald', message: 'Betaling gelukt (nagebootst)' },
  failed: { order: 'geannuleerd', message: 'Betaling mislukt (nagebootst)' },
  canceled: { order: 'geannuleerd', message: 'Betaling afgebroken door de klant (nagebootst)' },
}

const validRef = (ref) => typeof ref === 'string' && /^nep_[A-Za-z0-9_-]{20,40}$/.test(ref)

async function summary(sql, ref) {
  const [order] = await sql`
    SELECT o.id, o.number, o.status, o.delivery_method, o.subtotal_cents, o.shipping_cents,
           o.total_cents, o.vat_cents, o.discount_cents, o.discount_code, o.created_at, o.paid_at, o.ship_postcode, o.ship_city,
           p.status AS payment_status, p.provider, c.first_name, c.email,
           s.frequency, s.status AS subscription_status, s.next_delivery,
           CASE WHEN s.status IN ('actief', 'gepauzeerd') THEN s.manage_token END AS manage_token
    FROM payments p
    JOIN orders o ON o.id = p.order_id
    JOIN customers c ON c.id = o.customer_id
    LEFT JOIN subscriptions s ON s.id = o.subscription_id
    WHERE p.provider_ref = ${ref}`
  if (!order) return null
  const items = await sql`
    SELECT name, quantity, unit_price_cents, line_total_cents
    FROM order_items WHERE order_id = ${order.id} ORDER BY id`
  const { id, ...rest } = order
  return { ...rest, items }
}

export default async function handler(req, res) {
  if (!requireShop(res)) return
  const sql = getSql()

  try {
    if (req.method === 'GET') {
      const ref = req.query?.ref ?? new URL(req.url, 'http://x').searchParams.get('ref')
      if (!validRef(ref)) return sendJson(res, 400, { error: 'Onbekend kenmerk' })
      const data = await summary(sql, ref)
      return data ? sendJson(res, 200, data) : sendJson(res, 404, { error: 'Bestelling niet gevonden' })
    }

    if (req.method === 'POST') {
      const { ref, outcome } = readJson(req)
      const o = OUTCOMES[outcome]
      if (!validRef(ref) || !o) return sendJson(res, 400, { error: 'Ongeldige aanvraag' })

      const [result] = await sql`
        WITH p AS (
          UPDATE payments SET status = ${outcome}, method = 'nep', updated_at = now()
          WHERE provider_ref = ${ref} AND provider = 'nep' AND status = 'open'
          RETURNING order_id
        ), o AS (
          UPDATE orders SET status = ${o.order},
                            paid_at = CASE WHEN ${outcome}::text = 'paid' THEN now() END
          WHERE id IN (SELECT order_id FROM p)
          RETURNING id, subscription_id
        ), ab AS (
          UPDATE subscriptions SET
            status        = CASE WHEN ${outcome}::text = 'paid' THEN 'actief' ELSE 'mislukt' END,
            started_at    = CASE WHEN ${outcome}::text = 'paid' THEN now() END,
            mandate_ref   = CASE WHEN ${outcome}::text = 'paid' THEN 'nep_mandaat_' || ${ref}::text END,
            next_delivery = CASE WHEN ${outcome}::text = 'paid'
                                 THEN ((now() AT TIME ZONE 'Europe/Amsterdam')::date
                                       + CASE frequency WHEN 'week' THEN interval '7 days' ELSE interval '1 month' END)::date END
          WHERE id IN (SELECT subscription_id FROM o) AND status = 'nieuw'
          RETURNING id
        ), abe AS (
          INSERT INTO subscription_events (subscription_id, type, message)
          SELECT id, ${'betaling-' + outcome}::text,
                 CASE WHEN ${outcome}::text = 'paid' THEN 'Eerste betaling gelukt, abonnement actief (nagebootst)'
                      ELSE 'Eerste betaling niet gelukt, abonnement niet gestart' END
          FROM ab
        ), s AS (
          INSERT INTO stock_movements (product, delta, reason, order_id, created_by)
          SELECT oi.product, -oi.quantity, 'verkoop', oi.order_id, 'webshop'
          FROM order_items oi JOIN o ON o.id = oi.order_id
          WHERE ${outcome}::text = 'paid'
          RETURNING product, delta
        ), e AS (
          INSERT INTO order_events (order_id, type, message)
          SELECT id, ${'betaling-' + outcome}::text, ${o.message}::text FROM o
          UNION ALL
          SELECT o.id, 'voorraad', 'Van de voorraad: ' || string_agg((-s.delta) || ' × ' || pr.name, ', ')
          FROM o, s JOIN products pr ON pr.slug = s.product GROUP BY o.id
        )
        SELECT (SELECT count(*) FROM p)::int AS updated`

      const data = await summary(sql, ref)
      if (!data) return sendJson(res, 404, { error: 'Bestelling niet gevonden' })
      return sendJson(res, 200, { ...data, changed: result.updated > 0 })
    }

    sendJson(res, 405, { error: 'Alleen GET of POST' })
  } catch (err) {
    console.error('shop-payment', err)
    sendJson(res, 500, { error: 'Er ging iets mis, probeer het opnieuw', ...debugDetail(err) })
  }
}
