/* /api/beheer?actie=… → alles voor het beheer in één functie.
 *
 * Eén bestand omdat het Hobby-plan van Vercel maximaal 12 functies toestaat.
 * Alleen in de testomgeving (requireShop). Alles behalve start, login en me
 * vraagt een ingelogde beheerder.
 *
 * POST-aanvragen moeten de header X-Beheer: 1 meesturen. Samen met de
 * SameSite=Strict-cookie houdt dat aanvragen vanaf andere sites tegen.
 */

import { requireShop, sendJson, readJson, debugDetail } from './_shop.js'
import { getSql } from './_db.js'
import { normalizeCode } from './_discount.js'
import { verleng, verlengAlles, wijzig } from './_subscriptions.js'
import {
  hashPassword, verifyPassword, sameSecret, newSessionToken, sessionCookie, clearCookie,
  sessionDays, tokenFromRequest, currentAdmin, sha256, MAX_FAILED, LOCK_MINUTES,
} from './_auth.js'

const PAID = ['betaald', 'ingepakt', 'verzonden', 'geleverd']

/* Welke status mag naar welke. Terugbetalen gaat via een eigen actie. */
const NEXT = {
  open: ['geannuleerd'],
  betaald: ['ingepakt'],
  ingepakt: ['verzonden', 'betaald'],
  verzonden: ['geleverd', 'ingepakt'],
  geleverd: [],
  geannuleerd: [],
  terugbetaald: [],
}

const STATUS_TEXT = {
  ingepakt: 'Ingepakt',
  verzonden: 'Verzonden',
  geleverd: 'Geleverd',
  betaald: 'Terug naar betaald',
  geannuleerd: 'Geannuleerd',
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function param(req, key) {
  return req.query?.[key] ?? new URL(req.url, 'http://x').searchParams.get(key)
}

/* ---------- Toegang ---------- */

async function start(sql, req, res, body) {
  const key = process.env.ADMIN_SETUP_KEY
  if (!key) return sendJson(res, 403, { error: 'Account aanmaken staat uit (ADMIN_SETUP_KEY ontbreekt in Vercel)' })
  if (!sameSecret(str(body.key, 200), key)) return sendJson(res, 403, { error: 'Onjuiste aanmeldsleutel' })

  const name = str(body.name, 60)
  const email = str(body.email, 120).toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  const fields = {}
  if (!name) fields.name = 'Vul je naam in'
  if (!EMAIL.test(email)) fields.email = 'Vul een geldig e-mailadres in'
  if (password.length < 10) fields.password = 'Minstens 10 tekens'
  if (Object.keys(fields).length) return sendJson(res, 400, { error: 'Controleer je gegevens', fields })

  const hash = await hashPassword(password)
  const rows = await sql`
    INSERT INTO admin_users (email, name, password_hash) VALUES (${email}, ${name}, ${hash})
    ON CONFLICT (email) DO NOTHING RETURNING id`
  if (!rows.length) return sendJson(res, 409, { error: 'Dit e-mailadres heeft al een account; log in' })
  return createSession(sql, res, rows[0].id)
}

async function createSession(sql, res, userId) {
  const token = newSessionToken()
  await sql`
    INSERT INTO admin_sessions (token_hash, user_id, expires_at)
    VALUES (${sha256(token)}, ${userId}, now() + make_interval(days => ${sessionDays()}::int))`
  await sql`DELETE FROM admin_sessions WHERE expires_at < now()`
  res.setHeader('Set-Cookie', sessionCookie(token))
  const [me] = await sql`SELECT name, email FROM admin_users WHERE id = ${userId}`
  return sendJson(res, 200, { ok: true, me })
}

async function login(sql, req, res, body) {
  const email = str(body.email, 120).toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  const fail = () => sendJson(res, 401, { error: 'E-mailadres of wachtwoord klopt niet' })

  const [user] = await sql`
    SELECT id, password_hash, active, failed_logins, locked_until > now() AS locked
    FROM admin_users WHERE email = ${email}`
  if (!user || !user.active) {
    await verifyPassword(password, 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + 'A'.repeat(86)) // gelijke wachttijd
    return fail()
  }
  if (user.locked) return sendJson(res, 429, { error: `Te vaak geprobeerd. Wacht ${LOCK_MINUTES} minuten.` })

  if (!(await verifyPassword(password, user.password_hash))) {
    await sql`
      UPDATE admin_users SET
        failed_logins = CASE WHEN failed_logins + 1 >= ${MAX_FAILED}::int THEN 0 ELSE failed_logins + 1 END,
        locked_until  = CASE WHEN failed_logins + 1 >= ${MAX_FAILED}::int
                             THEN now() + make_interval(mins => ${LOCK_MINUTES}::int) ELSE locked_until END
      WHERE id = ${user.id}`
    return fail()
  }

  await sql`UPDATE admin_users SET failed_logins = 0, locked_until = NULL, last_login_at = now() WHERE id = ${user.id}`
  return createSession(sql, res, user.id)
}

async function logout(sql, req, res) {
  const token = tokenFromRequest(req)
  if (token) await sql`DELETE FROM admin_sessions WHERE token_hash = ${sha256(token)}`
  res.setHeader('Set-Cookie', clearCookie())
  return sendJson(res, 200, { ok: true })
}

/* ---------- Overzicht ---------- */

async function overzicht(sql, res) {
  const [kpi] = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'betaald')::int AS te_inpakken,
      COUNT(*) FILTER (WHERE status = 'ingepakt')::int AS te_verzenden,
      COALESCE(SUM(total_cents) FILTER (WHERE status = ANY(${PAID}) AND paid_at >= date_trunc('day', now() AT TIME ZONE 'Europe/Amsterdam') AT TIME ZONE 'Europe/Amsterdam'), 0)::int AS omzet_vandaag,
      COALESCE(SUM(total_cents) FILTER (WHERE status = ANY(${PAID}) AND paid_at >= now() - interval '7 days'), 0)::int AS omzet_7d,
      COUNT(*) FILTER (WHERE status = ANY(${PAID}) AND paid_at >= now() - interval '7 days')::int AS bestellingen_7d,
      COALESCE(SUM(total_cents) FILTER (WHERE status = ANY(${PAID}) AND paid_at >= now() - interval '30 days'), 0)::int AS omzet_30d,
      COUNT(*) FILTER (WHERE status = ANY(${PAID}) AND paid_at >= now() - interval '30 days')::int AS bestellingen_30d
    FROM orders`
  const [abo] = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'actief')::int AS actief,
      COUNT(*) FILTER (WHERE status = 'gepauzeerd')::int AS gepauzeerd,
      COUNT(*) FILTER (WHERE status = 'actief' AND next_delivery <= (now() AT TIME ZONE 'Europe/Amsterdam')::date)::int AS vandaag,
      COUNT(*) FILTER (WHERE status = 'actief' AND next_delivery <= (now() AT TIME ZONE 'Europe/Amsterdam')::date + 7)::int AS week,
      COALESCE(SUM(price_cents * quantity * CASE frequency WHEN 'week' THEN 52.0 / 12 ELSE 1 END) FILTER (WHERE status = 'actief'), 0)::int AS per_maand
    FROM subscriptions`
  kpi.abo = abo
  const voorraad = await stockRows(sql)
  const laatste = await orderList(sql, { limit: 8 })
  return sendJson(res, 200, { kpi, voorraad, laatste })
}

/* ---------- Bestellingen ---------- */

async function orderList(sql, { status = '', q = '', limit = 100 } = {}) {
  const zoek = q ? `%${q.toLowerCase()}%` : null
  return sql`
    SELECT o.number, o.status, o.created_at, o.total_cents, o.delivery_method, o.ship_city,
           c.first_name || ' ' || c.last_name AS klant, c.email,
           (SELECT string_agg(i.quantity || '× ' || i.name, ', ' ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS artikelen
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE (${status}::text = '' OR o.status = ${status}::text)
      AND (${zoek}::text IS NULL OR lower(c.first_name || ' ' || c.last_name || ' ' || c.email || ' ' || o.number::text) LIKE ${zoek}::text)
    ORDER BY o.created_at DESC
    LIMIT ${limit}::int`
}

async function orderDetail(sql, number) {
  const [order] = await sql`
    SELECT o.*, c.first_name, c.last_name, c.email, c.phone, c.newsletter,
           (SELECT COUNT(*) FROM orders x WHERE x.customer_id = o.customer_id AND x.status = ANY(${PAID}) AND x.created_at <= o.created_at)::int AS klant_bestellingen,
           (SELECT COALESCE(SUM(total_cents), 0) FROM orders x WHERE x.customer_id = o.customer_id AND x.status = ANY(${PAID}))::int AS klant_besteed
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE o.number = ${number}::int`
  if (!order) return null
  const [items, events, payments] = await Promise.all([
    sql`SELECT product, sku, name, unit_price_cents, quantity, vat_rate, line_total_cents FROM order_items WHERE order_id = ${order.id} ORDER BY id`,
    sql`SELECT type, message, created_by, created_at FROM order_events WHERE order_id = ${order.id} ORDER BY created_at DESC, id DESC`,
    sql`SELECT provider, provider_ref, method, status, amount_cents, test_mode, created_at, updated_at FROM payments WHERE order_id = ${order.id} ORDER BY id`,
  ])
  return { ...order, items, events, payments, next: NEXT[order.status] || [] }
}

async function setStatus(sql, res, admin, body) {
  const number = Number(body.nummer)
  const to = str(body.status, 20)
  const [order] = await sql`SELECT id, status FROM orders WHERE number = ${number}::int`
  if (!order) return sendJson(res, 404, { error: 'Bestelling niet gevonden' })
  if (!(NEXT[order.status] || []).includes(to)) {
    return sendJson(res, 409, { error: `Van ${order.status} naar ${to} kan niet` })
  }
  await sql`
    WITH o AS (UPDATE orders SET status = ${to} WHERE id = ${order.id} AND status = ${order.status} RETURNING id)
    INSERT INTO order_events (order_id, type, message, created_by)
    SELECT id, 'status', ${'Status: ' + (STATUS_TEXT[to] || to)}::text, ${admin.name}::text FROM o`
  return sendJson(res, 200, await orderDetail(sql, number))
}

/* Terugbetalen. Bij de nagebootste provider gebeurt dat meteen; bij een echte
   provider komt hier straks de aanroep naar Mollie of Stripe. */
async function refund(sql, res, admin, body) {
  const number = Number(body.nummer)
  const restock = body.voorraadTerug === true
  const [order] = await sql`
    SELECT o.id, o.status, p.provider FROM orders o
    JOIN payments p ON p.order_id = o.id AND p.status = 'paid'
    WHERE o.number = ${number}::int`
  if (!order) return sendJson(res, 404, { error: 'Geen betaalde bestelling gevonden' })
  if (!PAID.includes(order.status)) return sendJson(res, 409, { error: 'Deze bestelling is niet betaald' })
  if (order.provider !== 'nep') return sendJson(res, 501, { error: 'Terugbetalen via de echte provider komt later' })

  await sql`
    WITH o AS (
      UPDATE orders SET status = 'terugbetaald' WHERE id = ${order.id} AND status = ANY(${PAID}) RETURNING id
    ), p AS (
      UPDATE payments SET status = 'refunded', updated_at = now() WHERE order_id IN (SELECT id FROM o) AND status = 'paid'
    ), s AS (
      INSERT INTO stock_movements (product, delta, reason, order_id, created_by)
      SELECT i.product, i.quantity, 'retour', i.order_id, ${admin.name}::text
      FROM order_items i JOIN o ON o.id = i.order_id WHERE ${restock}::boolean
    )
    INSERT INTO order_events (order_id, type, message, created_by)
    SELECT id, 'terugbetaald',
           ${restock ? 'Terugbetaald (nagebootst), voorraad teruggeboekt' : 'Terugbetaald (nagebootst)'}::text,
           ${admin.name}::text FROM o`
  return sendJson(res, 200, await orderDetail(sql, number))
}

async function addNote(sql, res, admin, body) {
  const number = Number(body.nummer)
  const note = str(body.notitie, 1000)
  if (!note) return sendJson(res, 400, { error: 'Lege notitie' })
  const rows = await sql`
    INSERT INTO order_events (order_id, type, message, created_by)
    SELECT id, 'notitie', ${note}, ${admin.name} FROM orders WHERE number = ${number}::int
    RETURNING order_id`
  if (!rows.length) return sendJson(res, 404, { error: 'Bestelling niet gevonden' })
  return sendJson(res, 200, await orderDetail(sql, number))
}

/* ---------- Klanten ---------- */

async function customerList(sql, q = '') {
  const zoek = q ? `%${q.toLowerCase()}%` : null
  return sql`
    SELECT c.id, c.email, c.first_name, c.last_name, c.phone, c.newsletter, c.created_at,
           COUNT(o.id) FILTER (WHERE o.status = ANY(${PAID}))::int AS bestellingen,
           COALESCE(SUM(o.total_cents) FILTER (WHERE o.status = ANY(${PAID})), 0)::int AS besteed,
           MAX(o.created_at) AS laatste
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
    WHERE (${zoek}::text IS NULL OR lower(c.first_name || ' ' || c.last_name || ' ' || c.email) LIKE ${zoek}::text)
    GROUP BY c.id
    ORDER BY laatste DESC NULLS LAST
    LIMIT 500`
}

async function customerDetail(sql, id) {
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return null
  const [klant] = await sql`SELECT id, email, first_name, last_name, phone, newsletter, created_at FROM customers WHERE id = ${id}::uuid`
  if (!klant) return null
  const bestellingen = await sql`
    SELECT number, status, created_at, total_cents, delivery_method, ship_street, ship_house_number,
           ship_house_addition, ship_postcode, ship_city
    FROM orders WHERE customer_id = ${id}::uuid ORDER BY created_at DESC`
  return { ...klant, bestellingen }
}

function csvCell(v) {
  const s = v == null ? '' : String(v)
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

async function customersCsv(sql, res) {
  const rows = await customerList(sql)
  const head = ['e-mail', 'voornaam', 'achternaam', 'telefoon', 'nieuwsbrief', 'klant sinds', 'bestellingen', 'besteed (EUR)', 'laatste bestelling']
  const lines = rows.map((r) => [
    r.email, r.first_name, r.last_name, r.phone, r.newsletter ? 'ja' : 'nee',
    new Date(r.created_at).toISOString().slice(0, 10), r.bestellingen,
    (r.besteed / 100).toFixed(2).replace('.', ','), r.laatste ? new Date(r.laatste).toISOString().slice(0, 10) : '',
  ].map(csvCell).join(';'))
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="elan-klanten-test.csv"')
  res.setHeader('Cache-Control', 'no-store')
  res.end('﻿' + [head.join(';'), ...lines].join('\r\n'))
}

/* ---------- Voorraad ---------- */

async function stockRows(sql) {
  return sql`
    SELECT p.slug, p.sku, p.name, p.sold_online, p.active, p.low_stock_threshold,
           COALESCE(SUM(m.delta), 0)::int AS voorraad
    FROM products p LEFT JOIN stock_movements m ON m.product = p.slug
    GROUP BY p.slug ORDER BY p.sold_online DESC, p.slug`
}

async function stock(sql, res) {
  const [producten, mutaties] = await Promise.all([
    stockRows(sql),
    sql`
      SELECT m.product, m.delta, m.reason, m.lot, m.best_before, m.note, m.created_by, m.created_at, o.number
      FROM stock_movements m LEFT JOIN orders o ON o.id = m.order_id
      ORDER BY m.created_at DESC, m.id DESC LIMIT 100`,
  ])
  return sendJson(res, 200, { producten, mutaties })
}

async function addStock(sql, res, admin, body) {
  const product = str(body.product, 40)
  const reason = body.reden === 'correctie' ? 'correctie' : 'inkoop'
  const delta = Number(body.aantal)
  const lot = str(body.partij, 60) || null
  const bestBefore = /^\d{4}-\d{2}-\d{2}$/.test(body.tht || '') ? body.tht : null
  const note = str(body.notitie, 300) || null
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10000) {
    return sendJson(res, 400, { error: 'Vul een heel aantal in (niet 0)' })
  }
  if (reason === 'inkoop' && delta < 0) return sendJson(res, 400, { error: 'Inkoop is altijd een positief aantal' })
  const rows = await sql`
    INSERT INTO stock_movements (product, delta, reason, lot, best_before, note, created_by)
    SELECT slug, ${delta}::int, ${reason}::text, ${lot}::text, ${bestBefore}::date, ${note}::text, ${admin.name}::text
    FROM products WHERE slug = ${product}
    RETURNING id`
  if (!rows.length) return sendJson(res, 404, { error: 'Onbekend product' })
  return stock(sql, res)
}

async function setThreshold(sql, res, body) {
  const product = str(body.product, 40)
  const value = Number(body.drempel)
  if (!Number.isInteger(value) || value < 0 || value > 10000) return sendJson(res, 400, { error: 'Ongeldige ondergrens' })
  await sql`UPDATE products SET low_stock_threshold = ${value}::int WHERE slug = ${product}`
  return stock(sql, res)
}

/* ---------- Kortingscodes ---------- */

async function discountList(sql, res) {
  const codes = await sql`
    SELECT d.code, d.kind, d.value, d.description, d.valid_from, d.valid_until, d.max_uses,
           d.min_order_cents, d.once_per_customer, d.first_order_only, d.active, d.created_by, d.created_at,
           COUNT(o.id) FILTER (WHERE o.status <> 'geannuleerd')::int AS gebruikt,
           COUNT(o.id) FILTER (WHERE o.status = ANY(${PAID}))::int AS betaald,
           COALESCE(SUM(o.total_cents) FILTER (WHERE o.status = ANY(${PAID})), 0)::int AS omzet,
           COALESCE(SUM(o.discount_cents) FILTER (WHERE o.status = ANY(${PAID})), 0)::int AS korting
    FROM discount_codes d LEFT JOIN orders o ON o.discount_code = d.code
    GROUP BY d.code
    ORDER BY d.active DESC, d.created_at DESC`
  return sendJson(res, 200, codes)
}

async function addDiscount(sql, res, admin, body) {
  const code = normalizeCode(body.code)
  const kind = ['percentage', 'bedrag', 'verzending'].includes(body.soort) ? body.soort : ''
  const raw = Number(String(body.waarde ?? '').replace(',', '.'))
  const value = kind === 'percentage' ? Math.round(raw) : kind === 'bedrag' ? Math.round(raw * 100) : 0
  const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null)
  const maxUses = body.maxGebruik === '' || body.maxGebruik == null ? null : Number(body.maxGebruik)
  const minOrder = body.minBedrag === '' || body.minBedrag == null ? 0 : Math.round(Number(String(body.minBedrag).replace(',', '.')) * 100)

  const fields = {}
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) fields.code = '3 tot 30 tekens: letters, cijfers, - of _'
  if (!kind) fields.soort = 'Kies een soort korting'
  if (kind === 'percentage' && !(value >= 1 && value <= 100)) fields.waarde = 'Tussen 1 en 100 procent'
  if (kind === 'bedrag' && !(value >= 1 && value <= 100000)) fields.waarde = 'Vul een bedrag in'
  if (maxUses != null && !(Number.isInteger(maxUses) && maxUses >= 1)) fields.maxGebruik = 'Leeg of een heel getal'
  if (!(Number.isInteger(minOrder) && minOrder >= 0)) fields.minBedrag = 'Leeg of een bedrag'
  if (date(body.tot) && date(body.vanaf) && body.tot < body.vanaf) fields.tot = 'Ligt vóór de startdatum'
  if (Object.keys(fields).length) return sendJson(res, 400, { error: 'Controleer de code', fields })

  const rows = await sql`
    INSERT INTO discount_codes (code, kind, value, description, valid_from, valid_until, max_uses,
                                min_order_cents, once_per_customer, first_order_only, created_by)
    VALUES (${code}, ${kind}, ${value}::int, ${str(body.omschrijving, 200) || null}::text, ${date(body.vanaf)}::date,
            ${date(body.tot)}::date, ${maxUses}::int, ${minOrder}::int, ${body.eenmaalPerKlant !== false}::boolean,
            ${body.alleenEerste === true}::boolean, ${admin.name}::text)
    ON CONFLICT (code) DO NOTHING RETURNING code`
  if (!rows.length) return sendJson(res, 409, { error: 'Deze code bestaat al', fields: { code: 'Bestaat al' } })
  return discountList(sql, res)
}

async function toggleDiscount(sql, res, body) {
  const code = normalizeCode(body.code)
  await sql`UPDATE discount_codes SET active = ${body.actief === true}::boolean WHERE code = ${code}`
  return discountList(sql, res)
}

/* ---------- Abonnementen ---------- */

async function subscriptionList(sql, { status = '', q = '' }) {
  const zoek = q ? `%${q.toLowerCase()}%` : null
  return sql`
    SELECT s.id, s.frequency, s.status, s.next_delivery, s.price_cents, s.quantity, s.created_at, s.ship_city,
           c.first_name || ' ' || c.last_name AS klant, c.email,
           (SELECT COUNT(*) FROM orders o WHERE o.subscription_id = s.id AND o.status = ANY(${PAID}))::int AS leveringen
    FROM subscriptions s JOIN customers c ON c.id = s.customer_id
    WHERE (${status}::text = '' OR s.status = ${status}::text)
      AND (${status}::text <> '' OR s.status <> 'nieuw')
      AND (${zoek}::text IS NULL OR lower(c.first_name || ' ' || c.last_name || ' ' || c.email) LIKE ${zoek}::text)
    ORDER BY CASE s.status WHEN 'actief' THEN 0 WHEN 'gepauzeerd' THEN 1 ELSE 2 END, s.next_delivery NULLS LAST, s.created_at DESC
    LIMIT 500`
}

async function subscriptionDetail(sql, id) {
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return null
  const [s] = await sql`
    SELECT s.*, p.name AS product_name, c.id AS customer_id, c.first_name, c.last_name, c.email, c.phone,
           s.next_delivery <= (now() AT TIME ZONE 'Europe/Amsterdam')::date AS due
    FROM subscriptions s JOIN products p ON p.slug = s.product JOIN customers c ON c.id = s.customer_id
    WHERE s.id = ${id}::uuid`
  if (!s) return null
  const [orders, events] = await Promise.all([
    sql`SELECT number, status, created_at, total_cents, discount_code FROM orders WHERE subscription_id = ${id}::uuid ORDER BY created_at DESC`,
    sql`SELECT type, message, created_by, created_at FROM subscription_events WHERE subscription_id = ${id}::uuid ORDER BY created_at DESC, id DESC`,
  ])
  return { ...s, orders, events }
}

async function subscriptionAction(sql, res, admin, body) {
  const id = str(body.id, 36)
  if (!/^[0-9a-f-]{36}$/.test(id)) return sendJson(res, 400, { error: 'Onbekend abonnement' })
  const r = body.actie === 'verlengen'
    ? await verleng(sql, id, admin.name, { force: true })
    : await wijzig(sql, id, body.actie, admin.name, { frequentie: body.frequentie, reden: body.reden, adres: body.adres })
  if (!r.ok) return sendJson(res, r.fields ? 400 : 409, { error: r.error, fields: r.fields })
  return sendJson(res, 200, await subscriptionDetail(sql, id))
}

/* ---------- Router ---------- */

export default async function handler(req, res) {
  if (!requireShop(res)) return
  const sql = getSql()
  const actie = param(req, 'actie') || ''
  const isPost = req.method === 'POST'

  try {
    if (isPost && req.headers['x-beheer'] !== '1') return sendJson(res, 403, { error: 'Ongeldige aanvraag' })
    const body = isPost ? readJson(req) : {}

    if (isPost && actie === 'start') return await start(sql, req, res, body)
    if (isPost && actie === 'login') return await login(sql, req, res, body)
    if (isPost && actie === 'logout') return await logout(sql, req, res)

    const admin = await currentAdmin(sql, req)
    if (actie === 'me') {
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM admin_users`
      return sendJson(res, 200, { me: admin, heeftAccounts: n > 0, aanmeldenMogelijk: Boolean(process.env.ADMIN_SETUP_KEY) })
    }
    if (!admin) return sendJson(res, 401, { error: 'Log opnieuw in' })

    if (!isPost) {
      if (actie === 'overzicht') return await overzicht(sql, res)
      if (actie === 'bestellingen') return sendJson(res, 200, await orderList(sql, { status: str(param(req, 'status'), 20), q: str(param(req, 'q'), 80) }))
      if (actie === 'bestelling') {
        const d = await orderDetail(sql, Number(param(req, 'nummer')))
        return d ? sendJson(res, 200, d) : sendJson(res, 404, { error: 'Bestelling niet gevonden' })
      }
      if (actie === 'klanten') return sendJson(res, 200, await customerList(sql, str(param(req, 'q'), 80)))
      if (actie === 'klant') {
        const d = await customerDetail(sql, param(req, 'id'))
        return d ? sendJson(res, 200, d) : sendJson(res, 404, { error: 'Klant niet gevonden' })
      }
      if (actie === 'klanten-csv') return await customersCsv(sql, res)
      if (actie === 'voorraad') return await stock(sql, res)
      if (actie === 'kortingscodes') return await discountList(sql, res)
      if (actie === 'abonnementen') return sendJson(res, 200, await subscriptionList(sql, { status: str(param(req, 'status'), 20), q: str(param(req, 'q'), 80) }))
      if (actie === 'abonnement') {
        const d = await subscriptionDetail(sql, param(req, 'id'))
        return d ? sendJson(res, 200, d) : sendJson(res, 404, { error: 'Abonnement niet gevonden' })
      }
    } else {
      if (actie === 'status') return await setStatus(sql, res, admin, body)
      if (actie === 'terugbetalen') return await refund(sql, res, admin, body)
      if (actie === 'notitie') return await addNote(sql, res, admin, body)
      if (actie === 'voorraad') return await addStock(sql, res, admin, body)
      if (actie === 'ondergrens') return await setThreshold(sql, res, body)
      if (actie === 'kortingscode') return await addDiscount(sql, res, admin, body)
      if (actie === 'kortingscode-actief') return await toggleDiscount(sql, res, body)
      if (actie === 'abonnement') return await subscriptionAction(sql, res, admin, body)
      if (actie === 'leveringen') return sendJson(res, 200, await verlengAlles(sql, admin.name))
    }
    return sendJson(res, 404, { error: 'Onbekende actie' })
  } catch (err) {
    console.error('beheer', actie, err)
    return sendJson(res, 500, { error: 'Er ging iets mis', ...debugDetail(err) })
  }
}
