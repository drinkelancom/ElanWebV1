/* Prijzen, verzendkosten en btw. Alleen de server rekent; de browser toont.
 *
 * Bedragen in centen. Prijzen zijn inclusief btw; de btw wordt eruit
 * gerekend per regel (tarief/(100+tarief)). Verzendkosten volgen het tarief
 * van de producten (allemaal 9%).
 */

export const FREE_SHIPPING_FROM = 2995 // besloten: één case wordt al gratis bezorgd

/* Verzendkosten onder de grens zijn nog niet bepaald. Zolang alleen cases
   online staan komt een bestelling nooit onder de grens. */
export const SHIPPING_CENTS = Number(process.env.SHIPPING_CENTS || 695)

export const SHIPPING_VAT_RATE = 9

const vatOf = (grossCents, rate) => Math.round((grossCents * rate) / (100 + rate))

/* lines: [{ unit_price_cents, quantity, vat_rate }] */
export function quote(lines, delivery) {
  const subtotal = lines.reduce((sum, l) => sum + l.unit_price_cents * l.quantity, 0)
  const shipping = delivery === 'ophalen' || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_CENTS
  const vat =
    lines.reduce((sum, l) => sum + vatOf(l.unit_price_cents * l.quantity, Number(l.vat_rate)), 0) +
    vatOf(shipping, SHIPPING_VAT_RATE)
  return { subtotal, shipping, total: subtotal + shipping, vat }
}
