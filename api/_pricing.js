/* Prijzen, verzendkosten, korting en btw. Alleen de server rekent; de
 * browser toont.
 *
 * Bedragen in centen. Prijzen zijn inclusief btw; de btw wordt eruit
 * gerekend per regel (tarief/(100+tarief)). Korting gaat naar rato van de
 * regels van de prijs af, dus ook van de btw. Verzendkosten volgen het
 * tarief van de producten (allemaal 9%). De grens voor gratis verzending
 * kijkt naar het bedrag vóór korting, zodat één case met korting gratis
 * bezorgd blijft.
 */

export const FREE_SHIPPING_FROM = 2995 // besloten: één case wordt al gratis bezorgd

/* Verzendkosten onder de grens zijn nog niet bepaald. Zolang alleen cases
   online staan komt een bestelling nooit onder de grens. */
export const SHIPPING_CENTS = Number(process.env.SHIPPING_CENTS || 695)

export const SHIPPING_VAT_RATE = 9

const vatOf = (grossCents, rate) => Math.round((grossCents * rate) / (100 + rate))

function discountOn(subtotal, code) {
  if (!code) return 0
  if (code.kind === 'percentage') return Math.min(subtotal, Math.round((subtotal * code.value) / 100))
  if (code.kind === 'bedrag') return Math.min(subtotal, code.value)
  return 0
}

/* lines: [{ unit_price_cents, quantity, vat_rate }], code: { kind, value } of null,
   opts.freeShipping: altijd gratis (abonnement) */
export function quote(lines, delivery, code = null, opts = {}) {
  const subtotal = lines.reduce((sum, l) => sum + l.unit_price_cents * l.quantity, 0)
  const discount = discountOn(subtotal, code)
  const freeByCode = code?.kind === 'verzending'
  const shippingFull = opts.freeShipping || delivery === 'ophalen' || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_CENTS
  const shipping = freeByCode ? 0 : shippingFull

  let left = discount
  const vatGoods = lines.reduce((sum, l, n) => {
    const gross = l.unit_price_cents * l.quantity
    const share = n === lines.length - 1 ? left : Math.round((discount * gross) / (subtotal || 1))
    left -= share
    return sum + vatOf(gross - share, Number(l.vat_rate))
  }, 0)

  return {
    subtotal,
    discount,
    shipping,
    shippingDiscount: freeByCode ? shippingFull : 0,
    total: subtotal - discount + shipping,
    vat: vatGoods + vatOf(shipping, SHIPPING_VAT_RATE),
  }
}
