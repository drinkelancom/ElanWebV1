/* Winkelwagen in de browser: [{ slug, qty }] in localStorage.
 *
 * Alleen slugs en aantallen; prijzen komen bij het tonen uit productMeta en
 * bij het bestellen uit de database. localStorage kan ontbreken (privévenster,
 * geblokkeerde opslag): dan werkt de wagen gewoon zolang de pagina open is.
 */

import { useEffect, useState } from 'react'

const KEY = 'elan-cart'
const EVENT = 'elan-cart'
let memory = []

function read() {
  try {
    const raw = window.localStorage.getItem(KEY)
    const items = raw ? JSON.parse(raw) : memory
    return Array.isArray(items) ? items.filter((i) => i && typeof i.slug === 'string' && i.qty > 0) : []
  } catch {
    return memory
  }
}

function write(items) {
  memory = items
  try { window.localStorage.setItem(KEY, JSON.stringify(items)) } catch { /* alleen in geheugen */ }
  window.dispatchEvent(new Event(EVENT))
}

const clamp = (n) => Math.max(0, Math.min(50, Math.floor(Number(n) || 0)))

export const cart = {
  add(slug, qty = 1) {
    const items = read()
    const found = items.find((i) => i.slug === slug)
    if (found) found.qty = clamp(found.qty + qty)
    else items.push({ slug, qty: clamp(qty) })
    write(items.filter((i) => i.qty > 0))
  },
  set(slug, qty) {
    write(read().map((i) => (i.slug === slug ? { ...i, qty: clamp(qty) } : i)).filter((i) => i.qty > 0))
  },
  remove(slug) {
    write(read().filter((i) => i.slug !== slug))
  },
  clear() {
    write([])
  },
}

export function useCart() {
  const [items, setItems] = useState(read)
  useEffect(() => {
    const sync = () => setItems(read())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const count = items.reduce((n, i) => n + i.qty, 0)
  return { items, count }
}
