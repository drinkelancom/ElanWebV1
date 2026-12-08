/* Abonnementen: wat er geleverd wordt, verlengen en wijzigen.
 *
 * Een abonnement levert een case (elan-case-12) tegen de abonnementsprijs
 * van het product elan-abo, altijd met gratis verzending. Elke levering wordt
 * een gewone bestelling met status betaald, zodat inpakken en verzenden
 * hetzelfde blijft.
 *
 * Verlengen gebeurt nu met de hand vanuit het beheer (knop). Bij livegang
 * komt er een dagelijkse taak (Vercel Cron) die verlengAlles() aanroept en
 * echte incasso via de gekozen provider.
 */

import { randomBytes } from 'node:crypto'
import { quote } from './_pricing.js'

export const ABO_PRODUCT = 'elan-case-12'
export const ABO_PRICE = 'elan-abo'
export const FREQUENCIES = ['week', 'maand']
export const FREQ_TEXT = { week: 'elke week', maand: 'elke maand' }

/* Volgende datum als SQL-uitdrukking; f is 'week' of 'maand'. */
export const stepSql = (f) => (f === 'week' ? '7 days' : '1 month')

/* De regel voor een abonnementslevering, met prijs en voorraad uit de database. */
export async function aboLine(sql) {
  const [row] = await sql`
    SELECT c.slug, c.sku, c.name, c.vat_rate, a.price_cents,
           COALESCE((SELECT SUM(delta) FROM stock_movements m WHERE m.product = c.slug), 0)::int AS stock
    FROM products c, products a
    WHERE c.slug = ${ABO_PRODUCT} AND a.slug = ${ABO_PRICE}`
  if (!row || row.price_cents == null) return { error: 'Het abonnement is nog niet te koop' }
  if (row.stock < 1) return { error: 'De case is tijdelijk uitverkocht' }
  return { line: { ...row, name: `${row.name} · abonnement`, quantity: 1 } }
}

export const aboQuote = (line, code = null) =>
  quote([{ unit_price_cents: line.price_cents, quantity: line.quantity, vat_rate: line.vat_rate }], 'bezorgen', code, { freeShipping: true })

export const newManageToken = () => randomBytes(24).toString('base64url')

/* Eén levering aanmaken voor een actief abonnement.
   force: ook als de leverdatum nog niet bereikt is (testknop in het beheer). */
export async function verleng(sql, id, by, { force = false } = {}) {
  const [s] = await sql`
    SELECT s.*, p.sku, p.name, p.vat_rate,
           s.next_delivery <= (now() AT TIME ZONE 'Europe/Amsterdam')::date AS due,
           COALESCE((SELECT SUM(delta) FROM stock_movements m WHERE m.product = s.product), 0)::int AS stock
    FROM subscriptions s JOIN products p ON p.slug = s.product
    WHERE s.id = ${id}::uuid`
  if (!s) return { ok: false, error: 'Abonnement niet gevonden' }
  if (s.status !== 'actief') return { ok: false, error: 'Alleen een actief abonnement kan leveren' }
  if (!force && !s.due) return { ok: false, error: 'Nog niet aan de beurt' }
  if (s.stock < s.quantity) {
    await sql`INSERT INTO subscription_events (subscription_id, type, message, created_by)
              VALUES (${id}::uuid, 'voorraad', 'Levering niet aangemaakt: te weinig voorraad', ${by}::text)`
    return { ok: false, error: 'Te weinig voorraad' }
  }

  const totals = quote([{ unit_price_cents: s.price_cents, quantity: s.quantity, vat_rate: s.vat_rate }], 'bezorgen', null, { freeShipping: true })
  const ref = 'nep_' + randomBytes(18).toString('base64url')
  const step = stepSql(s.frequency)
  const name = `${s.name} · abonnement`

  const [row] = await sql`
    WITH o AS (
      INSERT INTO orders (customer_id, status, delivery_method, ship_name, ship_street, ship_house_number,
                          ship_house_addition, ship_postcode, ship_city, subtotal_cents, shipping_cents,
                          total_cents, vat_cents, test_mode, paid_at, subscription_id)
      VALUES (${s.customer_id}::uuid, 'betaald', 'bezorgen', ${s.ship_name}::text, ${s.ship_street}::text,
              ${s.ship_house_number}::text, ${s.ship_house_addition}::text, ${s.ship_postcode}::text, ${s.ship_city}::text,
              ${totals.subtotal}::int, 0, ${totals.total}::int, ${totals.vat}::int, true, now(), ${id}::uuid)
      RETURNING id, number
    ), i AS (
      INSERT INTO order_items (order_id, product, sku, name, unit_price_cents, quantity, vat_rate, line_total_cents)
      SELECT o.id, ${s.product}::text, ${s.sku}::text, ${name}::text, ${s.price_cents}::int, ${s.quantity}::int,
             ${String(s.vat_rate)}::numeric, ${s.price_cents * s.quantity}::int FROM o
    ), p AS (
      INSERT INTO payments (order_id, provider, provider_ref, method, status, amount_cents, test_mode)
      SELECT o.id, 'nep', ${ref}::text, 'nep-incasso', 'paid', ${totals.total}::int, true FROM o
    ), m AS (
      INSERT INTO stock_movements (product, delta, reason, order_id, created_by)
      SELECT ${s.product}::text, ${-s.quantity}::int, 'verkoop', o.id, 'abonnement' FROM o
    ), e AS (
      INSERT INTO order_events (order_id, type, message, created_by)
      SELECT o.id, 'geplaatst', ${`Levering van abonnement (${FREQ_TEXT[s.frequency]})`}::text, ${by}::text FROM o
      UNION ALL SELECT o.id, 'betaling-paid', 'Incasso gelukt (nagebootst)', NULL FROM o
      UNION ALL SELECT o.id, 'voorraad', ${`Van de voorraad: ${s.quantity} × ${s.name}`}::text, NULL FROM o
    ), u AS (
      UPDATE subscriptions
      SET next_delivery = (GREATEST(next_delivery, (now() AT TIME ZONE 'Europe/Amsterdam')::date) + ${step}::interval)::date
      WHERE id = ${id}::uuid
      RETURNING next_delivery
    ), se AS (
      INSERT INTO subscription_events (subscription_id, type, message, created_by)
      SELECT ${id}::uuid, 'levering', 'Levering #' || o.number || ' aangemaakt', ${by}::text FROM o
    )
    SELECT (SELECT number FROM o) AS number, (SELECT next_delivery FROM u) AS next_delivery`
  return { ok: true, number: row.number, next_delivery: row.next_delivery }
}

/* Alle abonnementen die vandaag (of eerder) aan de beurt zijn. */
export async function verlengAlles(sql, by) {
  const due = await sql`
    SELECT id FROM subscriptions
    WHERE status = 'actief' AND next_delivery <= (now() AT TIME ZONE 'Europe/Amsterdam')::date
    ORDER BY next_delivery`
  const result = { aangemaakt: [], mislukt: [] }
  for (const { id } of due) {
    const r = await verleng(sql, id, by)
    if (r.ok) result.aangemaakt.push(r.number)
    else result.mislukt.push({ id, error: r.error })
  }
  return result
}

const ACTIONS = {
  pauzeren: { from: ['actief'], text: 'Gepauzeerd' },
  hervatten: { from: ['gepauzeerd'], text: 'Hervat' },
  overslaan: { from: ['actief'], text: 'Volgende levering overgeslagen' },
  frequentie: { from: ['actief', 'gepauzeerd'], text: 'Frequentie gewijzigd' },
  opzeggen: { from: ['actief', 'gepauzeerd'], text: 'Opgezegd' },
  adres: { from: ['actief', 'gepauzeerd'], text: 'Bezorgadres gewijzigd' },
}

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/* Nieuw bezorgadres controleren; geeft { address } of { fields }. Alleen NL. */
export function checkAddress(a = {}) {
  const address = {
    postcode: clean(a.postcode, 7).toUpperCase().replace(/\s/g, ''),
    houseNumber: clean(a.houseNumber, 5),
    addition: clean(a.addition, 10) || null,
    street: clean(a.street, 100),
    city: clean(a.city, 80),
  }
  const fields = {}
  if (!/^[1-9][0-9]{3}[A-Z]{2}$/.test(address.postcode)) fields.postcode = 'Vul een Nederlandse postcode in'
  if (!/^[0-9]{1,5}$/.test(address.houseNumber)) fields.houseNumber = 'Vul je huisnummer in'
  if (!address.street) fields.street = 'Vul je straat in'
  if (!address.city) fields.city = 'Vul je plaats in'
  return Object.keys(fields).length ? { fields } : { address }
}

/* Wijziging door klant of beheer. by = 'klant' of de naam van de beheerder. */
export async function wijzig(sql, id, actie, by, extra = {}) {
  const a = ACTIONS[actie]
  if (!a) return { ok: false, error: 'Onbekende actie' }
  const [s] = await sql`SELECT status, frequency FROM subscriptions WHERE id = ${id}::uuid`
  if (!s) return { ok: false, error: 'Abonnement niet gevonden' }
  if (!a.from.includes(s.status)) return { ok: false, error: 'Dat kan niet bij de huidige status van het abonnement' }

  let message = a.text
  if (actie === 'pauzeren') {
    await sql`UPDATE subscriptions SET status = 'gepauzeerd', paused_at = now() WHERE id = ${id}::uuid`
  } else if (actie === 'hervatten') {
    await sql`UPDATE subscriptions SET status = 'actief', paused_at = NULL,
              next_delivery = GREATEST(next_delivery, (now() AT TIME ZONE 'Europe/Amsterdam')::date + 1)
              WHERE id = ${id}::uuid`
  } else if (actie === 'overslaan') {
    await sql`UPDATE subscriptions SET next_delivery = (next_delivery + ${stepSql(s.frequency)}::interval)::date WHERE id = ${id}::uuid`
  } else if (actie === 'frequentie') {
    const f = extra.frequentie
    if (!FREQUENCIES.includes(f)) return { ok: false, error: 'Kies elke week of elke maand' }
    if (f === s.frequency) return { ok: true }
    await sql`UPDATE subscriptions SET frequency = ${f} WHERE id = ${id}::uuid`
    message = `Frequentie gewijzigd naar ${FREQ_TEXT[f]}`
  } else if (actie === 'adres') {
    const { address: a, fields } = checkAddress(extra.adres)
    if (fields) return { ok: false, error: 'Controleer het adres', fields }
    await sql`UPDATE subscriptions SET ship_street = ${a.street}, ship_house_number = ${a.houseNumber},
              ship_house_addition = ${a.addition}::text, ship_postcode = ${a.postcode}, ship_city = ${a.city}
              WHERE id = ${id}::uuid`
    message = `Bezorgadres gewijzigd naar ${a.street} ${a.houseNumber}${a.addition ? ' ' + a.addition : ''}, ${a.postcode.slice(0, 4)} ${a.postcode.slice(4)} ${a.city}`
  } else if (actie === 'opzeggen') {
    const reden = typeof extra.reden === 'string' ? extra.reden.trim().slice(0, 300) : ''
    await sql`UPDATE subscriptions SET status = 'opgezegd', canceled_at = now(), cancel_reason = ${reden || null}::text WHERE id = ${id}::uuid`
    if (reden) message += `: ${reden}`
  }
  await sql`INSERT INTO subscription_events (subscription_id, type, message, created_by)
            VALUES (${id}::uuid, ${actie}::text, ${message}::text, ${by}::text)`
  return { ok: true }
}
