/* Wachtwoord voor de testomgeving van de webshop.
 *
 * Draait op Vercel vóór elke aanvraag. Productie (www.drinkelan.com) laat hij
 * altijd ongemoeid, net als elke omgeving zonder SHOP_PREVIEW_PASSWORD. Op de
 * previews zet je die variabele, en dan vraagt de browser om een wachtwoord
 * (gebruikersnaam maakt niet uit).
 *
 * Bewust een eigen wachtwoord in plaats van Vercels Password Protection: die
 * zit niet in het Hobby-plan.
 *
 * Edge-runtime zonder Node-modules of extra pakketten: de Node-variant liet
 * de build op Vercel mislukken. Niets teruggeven = de aanvraag gaat door.
 *
 * Orbit (server.mjs) gebruikt dit bestand niet; daar draait de shop ook niet.
 */

export const config = { runtime: 'edge' }

async function sha256(tekst) {
  const data = new TextEncoder().encode(tekst)
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data))
}

async function wachtwoordKlopt(header, wachtwoord) {
  const [type, gecodeerd] = (header || '').split(' ')
  if (type !== 'Basic' || !gecodeerd) return false
  let tekst
  try {
    tekst = new TextDecoder().decode(Uint8Array.from(atob(gecodeerd), (c) => c.charCodeAt(0)))
  } catch {
    return false
  }
  const [a, b] = await Promise.all([sha256(tekst.slice(tekst.indexOf(':') + 1)), sha256(wachtwoord)])
  let verschil = 0
  for (let i = 0; i < a.length; i++) verschil |= a[i] ^ b[i]
  return verschil === 0
}

export default async function middleware(request) {
  const wachtwoord = process.env.SHOP_PREVIEW_PASSWORD
  if (process.env.VERCEL_ENV === 'production' || !wachtwoord) return
  if (await wachtwoordKlopt(request.headers.get('authorization'), wachtwoord)) return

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
