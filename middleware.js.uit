/* Wachtwoord voor de testomgeving van de webshop.
 *
 * Draait op Vercel vóór elke aanvraag. Productie (www.drinkelan.com) laat hij
 * altijd ongemoeid, net als elke omgeving zonder SHOP_PREVIEW_PASSWORD. Op de
 * preview van de branch `webshop` zet je die variabele, en dan vraagt de
 * browser om een wachtwoord (gebruikersnaam maakt niet uit).
 *
 * Bewust een eigen wachtwoord in plaats van Vercels Password Protection: die
 * zit niet in het Hobby-plan. Vercel Authentication (inloggen met een
 * Vercel-account) werkt wel gratis, maar dan hebben Bryan en Isabel elk een
 * Vercel-account in het team nodig.
 *
 * Orbit (server.mjs) gebruikt dit bestand niet; daar draait de shop ook niet.
 */

import { next } from '@vercel/functions'
import { createHash, timingSafeEqual } from 'node:crypto'

const hash = (s) => createHash('sha256').update(String(s)).digest()

function wachtwoordKlopt(header, wachtwoord) {
  const [type, gecodeerd] = (header || '').split(' ')
  if (type !== 'Basic' || !gecodeerd) return false
  let tekst
  try {
    tekst = Buffer.from(gecodeerd, 'base64').toString('utf8')
  } catch {
    return false
  }
  const gegeven = tekst.slice(tekst.indexOf(':') + 1)
  return timingSafeEqual(hash(gegeven), hash(wachtwoord))
}

export default function middleware(request) {
  const wachtwoord = process.env.SHOP_PREVIEW_PASSWORD
  if (process.env.VERCEL_ENV === 'production' || !wachtwoord) return next()

  if (wachtwoordKlopt(request.headers.get('authorization'), wachtwoord)) {
    return next({ headers: { 'X-Robots-Tag': 'noindex, nofollow' } })
  }

  return new Response('ÉLAN testomgeving: wachtwoord nodig.', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="ELAN testomgeving", charset="UTF-8"',
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
