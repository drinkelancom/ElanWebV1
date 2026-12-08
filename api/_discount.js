/* Kortingscodes controleren. Alleen de server beslist of een code geldt.
 *
 * Regels per code: actief, geldig vanaf/tot (datum in Nederland), maximaal
 * aantal keer, minimum bestelbedrag, eenmaal per klant, alleen bij de eerste
 * bestelling. "Gebruikt" = bestellingen met deze code die niet geannuleerd
 * zijn; zo geeft een mislukte betaling de code weer vrij.
 */

export const normalizeCode = (v) => (typeof v === 'string' ? v.trim().toUpperCase().replace(/\s+/g, '').slice(0, 30) : '')

const eur = (c) => '€ ' + (c / 100).toFixed(2).replace('.', ',')

/* Geeft { ok: true, code } of { ok: false, error }. Zonder e-mail worden de
   klantregels overgeslagen; bij het plaatsen van de bestelling niet meer. */
export async function checkDiscount(sql, raw, { subtotal, email }) {
  const code = normalizeCode(raw)
  if (!code) return { ok: false, error: 'Vul een kortingscode in' }
  const [d] = await sql`
    SELECT d.*,
           (d.valid_from IS NULL OR d.valid_from <= (now() AT TIME ZONE 'Europe/Amsterdam')::date) AS started,
           (d.valid_until IS NULL OR d.valid_until >= (now() AT TIME ZONE 'Europe/Amsterdam')::date) AS not_expired,
           (SELECT COUNT(*) FROM orders o WHERE o.discount_code = d.code AND o.status <> 'geannuleerd')::int AS uses
    FROM discount_codes d WHERE d.code = ${code}`
  if (!d || !d.active || !d.started) return { ok: false, error: 'Deze kortingscode bestaat niet of is niet actief' }
  if (!d.not_expired) return { ok: false, error: 'Deze kortingscode is verlopen' }
  if (d.max_uses != null && d.uses >= d.max_uses) return { ok: false, error: 'Deze kortingscode is op' }
  if (subtotal < d.min_order_cents) return { ok: false, error: `Deze code geldt vanaf ${eur(d.min_order_cents)}` }

  if (email && (d.once_per_customer || d.first_order_only)) {
    const [h] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE o.discount_code = ${code} AND o.status <> 'geannuleerd')::int AS met_code,
        COUNT(*) FILTER (WHERE o.status NOT IN ('open', 'geannuleerd'))::int AS eerder
      FROM orders o JOIN customers c ON c.id = o.customer_id
      WHERE c.email = ${email}`
    if (d.once_per_customer && h.met_code > 0) return { ok: false, error: 'Je hebt deze kortingscode al gebruikt' }
    if (d.first_order_only && h.eerder > 0) return { ok: false, error: 'Deze code geldt alleen voor je eerste bestelling' }
  }
  return { ok: true, code: { code: d.code, kind: d.kind, value: d.value } }
}

/* Korte omschrijving voor klant en beheer. */
export function discountLabel(d) {
  if (!d) return ''
  if (d.kind === 'percentage') return `${d.value}% korting`
  if (d.kind === 'bedrag') return `${eur(d.value)} korting`
  return 'Gratis verzending'
}
