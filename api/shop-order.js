/* POST /api/shop-order → bestelling plaatsen en een betaling starten.
 *
 * Body: { items: [{ slug, qty }], customer: { email, firstName, lastName,
 *         phone? }, delivery: 'bezorgen' | 'ophalen', address: { postcode,
 *         houseNumber, addition?, street, city }, newsletter, acceptTerms }
 *
 * De server haalt prijzen en voorraad zelf uit de database; wat de browser
 * aan prijzen meestuurt wordt genegeerd. Klant, bestelling, regels, tijdlijn
 * en betaling gaan in één SQL-statement erin, dus alles of niets.
 *
 * Antwoord: { number, ref, paymentUrl }. De ref is het geheime kenmerk van
 * de betaling; daarmee haalt de klant later de status op.
 */

import { randomBytes } from 'node:crypto'
import { requireShop, shopConfig, sendJson, readJson, debugDetail } from './_shop.js'
import { getSql } from './_db.js'
import { quote } from './_pricing.js'

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const POSTCODE = /^[1-9][0-9]{3}\s?[A-Za-z]{2}$/
const HOUSE_NUMBER = /^[0-9]{1,5}$/

function validate(body) {
  const errors = {}
  const items = Array.isArray(body.items) ? body.items.slice(0, 10) : []
  const merged = new Map()
  for (const it of items) {
    const slug = str(it?.slug, 40)
    const qty = Number(it?.qty)
    if (!slug || !Number.isInteger(qty) || qty < 1 || qty > 50) continue
    merged.set(slug, Math.min(50, (merged.get(slug) || 0) + qty))
  }
  if (merged.size === 0) errors.items = 'Je winkelwagen is leeg'

  const c = body.customer || {}
  const customer = {
    email: str(c.email, 120).toLowerCase(),
    firstName: str(c.firstName, 60),
    lastName: str(c.lastName, 80),
    phone: str(c.phone, 30) || null,
  }
  if (!EMAIL.test(customer.email)) errors.email = 'Vul een geldig e-mailadres in'
  if (!customer.firstName) errors.firstName = 'Vul je voornaam in'
  if (!customer.lastName) errors.lastName = 'Vul je achternaam in'

  const delivery = body.delivery === 'ophalen' ? 'ophalen' : 'bezorgen'
  const a = body.address || {}
  const address = {
    postcode: str(a.postcode, 7).toUpperCase().replace(/\s/g, ''),
    houseNumber: str(a.houseNumber, 5),
    addition: str(a.addition, 10) || null,
    street: str(a.street, 100),
    city: str(a.city, 80),
  }
  if (delivery === 'bezorgen') {
    if (!POSTCODE.test(address.postcode)) errors.postcode = 'Vul een Nederlandse postcode in'
    if (!HOUSE_NUMBER.test(address.houseNumber)) errors.houseNumber = 'Vul je huisnummer in'
    if (!address.street) errors.street = 'Vul je straat in'
    if (!address.city) errors.city = 'Vul je plaats in'
  }
  if (body.acceptTerms !== true) errors.acceptTerms = 'Ga akkoord met de voorwaarden'

  return { errors, merged, customer, delivery, address, newsletter: body.newsletter === true }
}

export default async function handler(req, res) {
  if (!requireShop(res)) return
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Alleen POST' })

  const input = validate(readJson(req))
  if (Object.keys(input.errors).length) return sendJson(res, 400, { error: 'Controleer je gegevens', fields: input.errors })

  const cfg = shopConfig()
  if (cfg.paymentProvider !== 'nep') {
    return sendJson(res, 501, { error: `Betaalprovider ${cfg.paymentProvider} is nog niet gekoppeld` })
  }

  const sql = getSql()
  try {
    const slugs = [...input.merged.keys()]
    const products = await sql`
      SELECT p.slug, p.sku, p.name, p.price_cents, p.vat_rate, p.sold_online, p.active,
             COALESCE((SELECT SUM(delta) FROM stock_movements m WHERE m.product = p.slug), 0)::int AS stock
      FROM products p WHERE p.slug = ANY(${slugs})`

    const lines = []
    for (const slug of slugs) {
      const p = products.find((x) => x.slug === slug)
      const qty = input.merged.get(slug)
      if (!p || !p.sold_online || !p.active || p.price_cents == null) {
        return sendJson(res, 409, { error: `${p?.name || slug} is niet online te koop` })
      }
      if (p.stock < qty) {
        return sendJson(res, 409, { error: `Nog ${Math.max(0, p.stock)} op voorraad van ${p.name}` })
      }
      lines.push({ ...p, quantity: qty })
    }

    const totals = quote(lines.map((l) => ({ unit_price_cents: l.price_cents, quantity: l.quantity, vat_rate: l.vat_rate })), input.delivery)
    const ref = 'nep_' + randomBytes(18).toString('base64url')
    const { customer: c, address: a, delivery } = input
    const bezorgen = delivery === 'bezorgen'

    const [row] = await sql`
      WITH c AS (
        INSERT INTO customers (email, first_name, last_name, phone, newsletter)
        VALUES (${c.email}, ${c.firstName}, ${c.lastName}, ${c.phone}, ${input.newsletter}::boolean)
        ON CONFLICT (email) DO UPDATE SET
          first_name = EXCLUDED.first_name,
          last_name  = EXCLUDED.last_name,
          phone      = COALESCE(EXCLUDED.phone, customers.phone),
          newsletter = customers.newsletter OR EXCLUDED.newsletter
        RETURNING id
      ), o AS (
        INSERT INTO orders (customer_id, delivery_method, ship_name, ship_street, ship_house_number,
                            ship_house_addition, ship_postcode, ship_city,
                            subtotal_cents, shipping_cents, total_cents, vat_cents, test_mode)
        SELECT c.id, ${delivery}::text, ${c.firstName + ' ' + c.lastName}::text,
               ${bezorgen ? a.street : null}::text, ${bezorgen ? a.houseNumber : null}::text,
               ${bezorgen ? a.addition : null}::text, ${bezorgen ? a.postcode : null}::text, ${bezorgen ? a.city : null}::text,
               ${totals.subtotal}::int, ${totals.shipping}::int, ${totals.total}::int, ${totals.vat}::int, true
        FROM c
        RETURNING id, number
      ), i AS (
        INSERT INTO order_items (order_id, product, sku, name, unit_price_cents, quantity, vat_rate, line_total_cents)
        SELECT o.id, x.product, x.sku, x.name, x.price, x.qty, x.vat, x.price * x.qty
        FROM o, unnest(${lines.map((l) => l.slug)}::text[], ${lines.map((l) => l.sku)}::text[],
                       ${lines.map((l) => l.name)}::text[], ${lines.map((l) => l.price_cents)}::int[],
                       ${lines.map((l) => l.quantity)}::int[], ${lines.map((l) => String(l.vat_rate))}::numeric[])
             AS x(product, sku, name, price, qty, vat)
      ), e AS (
        INSERT INTO order_events (order_id, type, message)
        SELECT o.id, 'geplaatst', 'Bestelling geplaatst via de webshop' FROM o
      ), p AS (
        INSERT INTO payments (order_id, provider, provider_ref, status, amount_cents, test_mode)
        SELECT o.id, 'nep', ${ref}::text, 'open', ${totals.total}::int, true FROM o
      )
      SELECT number FROM o`

    sendJson(res, 201, { number: row.number, ref, paymentUrl: `/#/shop/betalen?ref=${encodeURIComponent(ref)}` })
  } catch (err) {
    console.error('shop-order', err)
    sendJson(res, 500, { error: 'Bestellen lukte niet, probeer het opnieuw', ...debugDetail(err) })
  }
}
