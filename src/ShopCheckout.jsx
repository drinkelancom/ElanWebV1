/* Webshop-onderdelen voor de testomgeving (fase 1): winkelwagen, afrekenen,
 * nagebootste betaalpagina en bevestiging. Alleen in gebruik als SHOP_TEST
 * aan staat (zie data.js); op www.drinkelan.com wordt dit niet getoond.
 *
 * Routes: #/shop/winkelwagen, #/shop/afrekenen, #/shop/betalen?ref=…,
 *         #/shop/bestelling?ref=…
 */

import { useEffect, useState } from 'react'
import { productMeta } from './data.js'
import { euro } from './content.js'
import { useLang } from './lang.jsx'
import { cart, useCart } from './cart.js'

const FREE_SHIPPING_FROM = 29.95

const TEXT = {
  nl: {
    addToCart: 'In winkelwagen',
    added: 'Toegevoegd',
    toCart: 'Naar je winkelwagen',
    qty: 'Aantal',
    less: 'Eén minder',
    more: 'Eén meer',
    cartTitle: 'Je winkelwagen',
    cartEmpty: 'Je winkelwagen is leeg.',
    toShop: 'Naar de shop',
    keepShopping: 'Verder winkelen',
    remove: 'Verwijderen',
    summary: 'Overzicht',
    subtotal: 'Subtotaal',
    shipping: 'Verzending',
    free: 'Gratis',
    shippingCalc: 'Wordt berekend',
    total: 'Totaal',
    vatIncl: 'inclusief 9% btw',
    discount: 'Korting',
    codeLabel: 'Kortingscode',
    codeApply: 'Toepassen',
    codeRemove: 'Verwijderen',
    codeChecking: 'Controleren…',
    freeShipping: 'Je verzending is gratis',
    toCheckout: 'Afrekenen',
    checkoutTitle: 'Afrekenen',
    yourDetails: 'Je gegevens',
    email: 'E-mailadres',
    emailHint: 'Hier sturen we je bevestiging heen.',
    firstName: 'Voornaam',
    lastName: 'Achternaam',
    phone: 'Telefoon (optioneel)',
    deliveryTitle: 'Bezorgen of ophalen',
    deliver: 'Thuisbezorgd',
    deliverSub: 'Alleen binnen Nederland, met track & trace',
    pickup: 'Ophalen',
    pickupSub: 'Adres en tijd spreken we per mail met je af',
    postcode: 'Postcode',
    houseNumber: 'Huisnummer',
    addition: 'Toevoeging',
    street: 'Straat',
    city: 'Plaats',
    newsletter: 'Stuur me af en toe nieuws en aanbiedingen',
    terms: 'Ik ga akkoord met de algemene voorwaarden en het privacybeleid',
    placeOrder: 'Bestellen en betalen',
    placing: 'Even geduld…',
    testNote: 'Testomgeving: je gaat naar een nagebootste betaalpagina, er wordt niets afgeschreven.',
    payTitle: 'Testbetaling',
    payLead: 'Dit is een nagebootste betaalpagina. Kies wat er met de betaling gebeurt.',
    order: 'Bestelling',
    amount: 'Bedrag',
    payOk: 'Betaling gelukt',
    payFail: 'Betaling mislukt',
    payCancel: 'Betaling afbreken',
    loading: 'Laden…',
    notFound: 'Deze bestelling kunnen we niet vinden.',
    thanksScript: 'dank je wel!',
    thanksTitle: (n) => `Bestelling #${n} is betaald`,
    thanksBody: (name) => `Bedankt ${name}. In de echte shop krijg je nu een bevestiging per mail; in de testomgeving gebeurt dat nog niet.`,
    failedTitle: 'Betaling niet gelukt',
    failedBody: 'Er is niets afgeschreven. Je winkelwagen staat nog klaar, dus je kunt het opnieuw proberen.',
    openTitle: 'Betaling nog niet afgerond',
    backToCart: 'Terug naar je winkelwagen',
    toPay: 'Naar de betaling',
    deliveryTo: 'Bezorgd in',
    pickupInfo: 'Ophalen: we mailen je over adres en tijd.',
    error: 'Er ging iets mis. Probeer het opnieuw.',
    cartLabel: (n) => `Winkelwagen, ${n} ${n === 1 ? 'artikel' : 'artikelen'}`,
  },
  en: {
    addToCart: 'Add to cart',
    added: 'Added',
    toCart: 'Go to your cart',
    qty: 'Quantity',
    less: 'One less',
    more: 'One more',
    cartTitle: 'Your cart',
    cartEmpty: 'Your cart is empty.',
    toShop: 'Go to the shop',
    keepShopping: 'Keep shopping',
    remove: 'Remove',
    summary: 'Summary',
    subtotal: 'Subtotal',
    shipping: 'Shipping',
    free: 'Free',
    shippingCalc: 'Calculated at checkout',
    total: 'Total',
    vatIncl: 'including 9% VAT',
    discount: 'Discount',
    codeLabel: 'Discount code',
    codeApply: 'Apply',
    codeRemove: 'Remove',
    codeChecking: 'Checking…',
    freeShipping: 'Your shipping is free',
    toCheckout: 'Checkout',
    checkoutTitle: 'Checkout',
    yourDetails: 'Your details',
    email: 'Email address',
    emailHint: 'We send your confirmation here.',
    firstName: 'First name',
    lastName: 'Last name',
    phone: 'Phone (optional)',
    deliveryTitle: 'Delivery or pickup',
    deliver: 'Home delivery',
    deliverSub: 'Netherlands only, with track & trace',
    pickup: 'Pickup',
    pickupSub: 'We email you about address and time',
    postcode: 'Postcode',
    houseNumber: 'House number',
    addition: 'Addition',
    street: 'Street',
    city: 'City',
    newsletter: 'Send me news and offers now and then',
    terms: 'I agree to the terms and conditions and the privacy policy',
    placeOrder: 'Order and pay',
    placing: 'One moment…',
    testNote: 'Test environment: you go to a simulated payment page, nothing is charged.',
    payTitle: 'Test payment',
    payLead: 'This is a simulated payment page. Choose what happens to the payment.',
    order: 'Order',
    amount: 'Amount',
    payOk: 'Payment succeeds',
    payFail: 'Payment fails',
    payCancel: 'Cancel payment',
    loading: 'Loading…',
    notFound: 'We cannot find this order.',
    thanksScript: 'thank you!',
    thanksTitle: (n) => `Order #${n} is paid`,
    thanksBody: (name) => `Thanks ${name}. In the real shop you now get a confirmation email; the test environment does not send one yet.`,
    failedTitle: 'Payment did not go through',
    failedBody: 'Nothing was charged. Your cart is still there, so you can try again.',
    openTitle: 'Payment not finished yet',
    backToCart: 'Back to your cart',
    toPay: 'Go to payment',
    deliveryTo: 'Delivered in',
    pickupInfo: 'Pickup: we will email you about address and time.',
    error: 'Something went wrong. Please try again.',
    cartLabel: (n) => `Cart, ${n} ${n === 1 ? 'item' : 'items'}`,
  },
}

function useText() {
  const { lang, t } = useLang()
  return { s: TEXT[lang] || TEXT.nl, t }
}

const cents = (c) => euro((c || 0) / 100)

/* Producten in de wagen met tekst en prijs; onbekende of niet-online slugs vallen weg. */
function useCartLines() {
  const { t } = useLang()
  const { items, count } = useCart()
  const lines = items
    .map((i) => {
      const meta = productMeta[i.slug]
      const text = t.products.find((p) => p.slug === i.slug)
      if (!meta?.shopOnline || !text) return null
      return { ...text, ...meta, qty: i.qty, line: meta.price * i.qty }
    })
    .filter(Boolean)
  const subtotal = lines.reduce((n, l) => n + l.line, 0)
  return { lines, count, subtotal }
}

function Stepper({ value, onChange }) {
  const { s } = useText()
  return (
    <div className="sc-stepper">
      <button type="button" aria-label={s.less} onClick={() => onChange(Math.max(1, value - 1))}>−</button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label={s.more} onClick={() => onChange(Math.min(50, value + 1))}>+</button>
    </div>
  )
}

/* ---------- Koopblok op de productpagina ---------- */
export function CartBuyBlock({ product }) {
  const { s } = useText()
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  return (
    <div className="buy-block sc-buy">
      <div className="sc-buy-row">
        <Stepper value={qty} onChange={(n) => { setQty(n); setAdded(false) }} />
        <button
          type="button"
          className="btn btn-primary sc-buy-btn"
          onClick={() => { cart.add(product.slug, qty); setAdded(true) }}
        >
          {s.addToCart} · {euro(product.price * qty)}
        </button>
      </div>
      {added && (
        <p className="sc-added" role="status">
          ✓ {s.added}. <a href="#/shop/winkelwagen">{s.toCart} →</a>
        </p>
      )}
    </div>
  )
}

/* ---------- Zwevende knop naar de winkelwagen ---------- */
export function CartPill() {
  const { s } = useText()
  const { count } = useCart()
  if (!count) return null
  return (
    <a href="#/shop/winkelwagen" className="sc-pill" aria-label={s.cartLabel(count)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 7h12l-1 13H7L6 7z" /><path d="M9 7a3 3 0 0 1 6 0" />
      </svg>
      <span>{count}</span>
    </a>
  )
}

function Totals({ subtotal, discount }) {
  const { s } = useText()
  const free = subtotal >= FREE_SHIPPING_FROM || discount?.shippingDiscount > 0 || (discount && discount.shipping === 0)
  const total = discount ? discount.total / 100 : subtotal
  return (
    <dl className="sc-totals">
      <div><dt>{s.subtotal}</dt><dd>{euro(subtotal)}</dd></div>
      {discount && discount.discount > 0 && (
        <div className="sc-discount"><dt>{s.discount} <span className="sc-code">{discount.code}</span></dt><dd>− {cents(discount.discount)}</dd></div>
      )}
      <div><dt>{s.shipping}</dt><dd className={free ? 'sc-free' : ''}>{free ? s.free : s.shippingCalc}</dd></div>
      <div className="sc-total"><dt>{s.total}</dt><dd>{euro(total)}</dd></div>
      <div className="sc-vat"><dt>{s.vatIncl}</dt><dd /></div>
    </dl>
  )
}

/* ---------- Kortingscode bij het afrekenen ---------- */
function DiscountField({ discount, setDiscount, lines, email, delivery }) {
  const { s } = useText()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const items = lines.map((l) => ({ slug: l.slug, qty: l.qty }))
  const itemsKey = JSON.stringify(items)

  const check = async (value) => {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/shop-order?actie=korting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: value, items, email, delivery }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) { setDiscount(data); setCode('') } else { setDiscount(null); setError(data.error || s.error) }
    } catch { setError(s.error) } finally { setBusy(false) }
  }

  // Wagen of bezorging veranderd: bedragen opnieuw laten uitrekenen.
  useEffect(() => { if (discount) check(discount.code) }, [itemsKey, delivery]) // eslint-disable-line react-hooks/exhaustive-deps

  if (discount) {
    return (
      <p className="sc-code-on">
        <span>✓ <span className="sc-code">{discount.code}</span> · {discount.label}</span>
        <button type="button" className="sc-link" onClick={() => setDiscount(null)}>{s.codeRemove}</button>
      </p>
    )
  }
  if (!open) return <button type="button" className="sc-link sc-code-toggle" onClick={() => setOpen(true)}>{s.codeLabel}?</button>
  return (
    <div className="sc-code-field">
      <div className="sc-code-row">
        <input aria-label={s.codeLabel} placeholder={s.codeLabel} value={code} autoCapitalize="characters" autoFocus
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (code.trim()) check(code) } }} />
        <button type="button" className="sc-code-btn" disabled={busy || !code.trim()} onClick={() => check(code)}>
          {busy ? s.codeChecking : s.codeApply}
        </button>
      </div>
      {error && <p className="sc-error" role="alert">{error}</p>}
    </div>
  )
}

/* ---------- Winkelwagen ---------- */
export function CartPage() {
  const { s } = useText()
  const { lines, subtotal } = useCartLines()

  if (!lines.length) {
    return (
      <section className="section sc-page">
        <div className="container sc-narrow">
          <h1 className="display">{s.cartTitle}</h1>
          <p className="lead">{s.cartEmpty}</p>
          <a href="#/shop" className="btn btn-primary">{s.toShop} →</a>
        </div>
      </section>
    )
  }

  return (
    <section className="section sc-page">
      <div className="container">
        <a href="#/shop" className="shop-back">← {s.keepShopping}</a>
        <h1 className="display sc-title">{s.cartTitle}</h1>
        <div className="sc-grid">
          <div className="sc-main">
            {subtotal >= FREE_SHIPPING_FROM && <p className="sc-note-free">✓ {s.freeShipping}</p>}
            <ul className="sc-lines">
              {lines.map((l) => (
                <li key={l.slug} className="sc-line">
                  <a href={`#/shop/${l.slug}`} className={`sc-line-media ${l.mediaFit === 'cover' ? 'is-photo' : ''}`}>
                    <img src={l.image} alt="" />
                  </a>
                  <div className="sc-line-info">
                    <h2>{l.name}</h2>
                    <p>{euro(l.price)} {l.unit}</p>
                    <button type="button" className="sc-link" onClick={() => cart.remove(l.slug)}>{s.remove}</button>
                  </div>
                  <Stepper value={l.qty} onChange={(n) => cart.set(l.slug, n)} />
                  <p className="sc-line-total">{euro(l.line)}</p>
                </li>
              ))}
            </ul>
          </div>
          <aside className="sc-side">
            <h2>{s.summary}</h2>
            <Totals subtotal={subtotal} />
            <a href="#/shop/afrekenen" className="btn btn-primary btn-block">{s.toCheckout} →</a>
          </aside>
        </div>
      </div>
    </section>
  )
}

/* ---------- Afrekenen ---------- */
function Field({ label, error, hint, className = '', ...props }) {
  return (
    <label className={`sc-field ${className}`}>
      <span>{label}</span>
      <input {...props} aria-invalid={error ? 'true' : undefined} />
      {hint && !error && <small>{hint}</small>}
      {error && <small className="sc-error">{error}</small>}
    </label>
  )
}

/* Straat en plaats bij postcode + huisnummer, via de open adresservice van PDOK. */
function useAddressLookup(postcode, houseNumber, onFound) {
  useEffect(() => {
    const pc = postcode.replace(/\s/g, '').toUpperCase()
    if (!/^[1-9][0-9]{3}[A-Z]{2}$/.test(pc) || !/^[0-9]{1,5}$/.test(houseNumber)) return
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const q = encodeURIComponent(`postcode:${pc} and huisnummer:${houseNumber}`)
        const res = await fetch(
          `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${q}&fq=type:adres&rows=1&fl=straatnaam,woonplaatsnaam`,
          { signal: ctrl.signal },
        )
        const doc = (await res.json())?.response?.docs?.[0]
        if (doc) onFound({ street: doc.straatnaam, city: doc.woonplaatsnaam })
      } catch { /* dan vult de klant het zelf in */ }
    }, 350)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [postcode, houseNumber])
}

export function CheckoutPage() {
  const { s } = useText()
  const { lines, subtotal } = useCartLines()
  const [form, setForm] = useState({
    email: '', firstName: '', lastName: '', phone: '',
    delivery: 'bezorgen', postcode: '', houseNumber: '', addition: '', street: '', city: '',
    newsletter: false, acceptTerms: false,
  })
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')
  const [discount, setDiscount] = useState(null)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  useAddressLookup(form.postcode, form.houseNumber, (a) => setForm((f) => ({ ...f, ...a })))

  if (!lines.length) return <CartPage />

  const onSubmit = async (e) => {
    e.preventDefault()
    if (status === 'sending') return
    setStatus('sending')
    setErrors({})
    setMessage('')
    try {
      const res = await fetch('/api/shop-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: lines.map((l) => ({ slug: l.slug, qty: l.qty })),
          customer: { email: form.email, firstName: form.firstName, lastName: form.lastName, phone: form.phone },
          delivery: form.delivery,
          address: { postcode: form.postcode, houseNumber: form.houseNumber, addition: form.addition, street: form.street, city: form.city },
          newsletter: form.newsletter,
          acceptTerms: form.acceptTerms,
          discountCode: discount?.code || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.paymentUrl) {
        window.location.href = data.paymentUrl
        return
      }
      setErrors(data.fields || {})
      if (data.fields?.discountCode) setDiscount(null)
      setMessage(data.error || s.error)
      setStatus('idle')
    } catch {
      setMessage(s.error)
      setStatus('idle')
    }
  }

  const bezorgen = form.delivery === 'bezorgen'

  return (
    <section className="section sc-page">
      <div className="container">
        <a href="#/shop/winkelwagen" className="shop-back">← {s.backToCart}</a>
        <h1 className="display sc-title">{s.checkoutTitle}</h1>
        <form className="sc-grid" onSubmit={onSubmit} noValidate>
          <div className="sc-main sc-form">
            <fieldset>
              <legend>{s.yourDetails}</legend>
              <Field label={s.email} type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={errors.email} hint={s.emailHint} />
              <div className="sc-row">
                <Field label={s.firstName} autoComplete="given-name" required value={form.firstName} onChange={set('firstName')} error={errors.firstName} />
                <Field label={s.lastName} autoComplete="family-name" required value={form.lastName} onChange={set('lastName')} error={errors.lastName} />
              </div>
              <Field label={s.phone} type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
            </fieldset>

            <fieldset>
              <legend>{s.deliveryTitle}</legend>
              <div className="sc-options">
                <label className={`sc-option ${bezorgen ? 'is-on' : ''}`}>
                  <input type="radio" name="delivery" value="bezorgen" checked={bezorgen} onChange={set('delivery')} />
                  <span><strong>{s.deliver}</strong><small>{s.deliverSub}</small></span>
                  <em>{s.free}</em>
                </label>
                <label className={`sc-option ${!bezorgen ? 'is-on' : ''}`}>
                  <input type="radio" name="delivery" value="ophalen" checked={!bezorgen} onChange={set('delivery')} />
                  <span><strong>{s.pickup}</strong><small>{s.pickupSub}</small></span>
                  <em>{s.free}</em>
                </label>
              </div>
              {bezorgen && (
                <>
                  <div className="sc-row sc-row-3">
                    <Field label={s.postcode} autoComplete="postal-code" required value={form.postcode} onChange={set('postcode')} error={errors.postcode} />
                    <Field label={s.houseNumber} inputMode="numeric" required value={form.houseNumber} onChange={set('houseNumber')} error={errors.houseNumber} />
                    <Field label={s.addition} value={form.addition} onChange={set('addition')} />
                  </div>
                  <div className="sc-row">
                    <Field label={s.street} autoComplete="address-line1" required value={form.street} onChange={set('street')} error={errors.street} />
                    <Field label={s.city} autoComplete="address-level2" required value={form.city} onChange={set('city')} error={errors.city} />
                  </div>
                </>
              )}
            </fieldset>

            <label className="sc-check">
              <input type="checkbox" checked={form.newsletter} onChange={set('newsletter')} />
              <span>{s.newsletter}</span>
            </label>
            <label className="sc-check">
              <input type="checkbox" checked={form.acceptTerms} onChange={set('acceptTerms')} aria-invalid={errors.acceptTerms ? 'true' : undefined} />
              <span>{s.terms}</span>
            </label>
            {errors.acceptTerms && <p className="sc-error">{errors.acceptTerms}</p>}
          </div>

          <aside className="sc-side">
            <h2>{s.summary}</h2>
            <ul className="sc-mini">
              {lines.map((l) => (
                <li key={l.slug}><span>{l.qty} × {l.name}</span><span>{euro(l.line)}</span></li>
              ))}
            </ul>
            <DiscountField discount={discount} setDiscount={setDiscount} lines={lines} email={form.email} delivery={form.delivery} />
            <Totals subtotal={subtotal} discount={discount} />
            <button type="submit" className="btn btn-primary btn-block" disabled={status === 'sending'}>
              {status === 'sending' ? s.placing : `${s.placeOrder} · ${discount ? cents(discount.total) : euro(subtotal)}`}
            </button>
            {message && <p className="sc-error" role="alert">{message}</p>}
            <p className="sc-test">{s.testNote}</p>
          </aside>
        </form>
      </div>
    </section>
  )
}

/* ---------- Bestelling ophalen op kenmerk ---------- */
function useOrder(ref) {
  const [state, setState] = useState({ status: 'loading', data: null })
  useEffect(() => {
    if (!ref) { setState({ status: 'missing', data: null }); return }
    let live = true
    fetch(`/api/shop-payment?ref=${encodeURIComponent(ref)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => live && setState({ status: 'ok', data }))
      .catch(() => live && setState({ status: 'missing', data: null }))
    return () => { live = false }
  }, [ref])
  return [state, setState]
}

const refFromHash = (hash) => new URLSearchParams(hash.split('?')[1] || '').get('ref')

function OrderItems({ data }) {
  const { s } = useText()
  return (
    <>
      <ul className="sc-mini">
        {data.items.map((i) => (
          <li key={i.name}><span>{i.quantity} × {i.name}</span><span>{cents(i.line_total_cents)}</span></li>
        ))}
      </ul>
      <dl className="sc-totals">
        {data.discount_cents > 0 && (
          <div className="sc-discount"><dt>{s.discount} <span className="sc-code">{data.discount_code}</span></dt><dd>− {cents(data.discount_cents)}</dd></div>
        )}
        <div><dt>{s.shipping}</dt><dd className={data.shipping_cents ? '' : 'sc-free'}>{data.shipping_cents ? cents(data.shipping_cents) : s.free}</dd></div>
        <div className="sc-total"><dt>{s.total}</dt><dd>{cents(data.total_cents)}</dd></div>
        <div className="sc-vat"><dt>{s.vatIncl}</dt><dd>{cents(data.vat_cents)}</dd></div>
      </dl>
    </>
  )
}

/* ---------- Nagebootste betaalpagina ---------- */
export function PayPage({ hash }) {
  const { s } = useText()
  const ref = refFromHash(hash)
  const [{ status, data }] = useOrder(ref)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const pay = async (outcome) => {
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/shop-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref, outcome }),
      })
      if (!res.ok) throw new Error()
      if (outcome === 'paid') cart.clear()
      window.location.hash = `#/shop/bestelling?ref=${encodeURIComponent(ref)}`
    } catch {
      setError(s.error)
      setSending(false)
    }
  }

  if (status === 'loading') return <section className="section sc-page"><div className="container sc-narrow"><p>{s.loading}</p></div></section>
  if (status !== 'ok') return <section className="section sc-page"><div className="container sc-narrow"><p className="lead">{s.notFound}</p></div></section>
  if (data.payment_status !== 'open') {
    window.location.replace(`#/shop/bestelling?ref=${encodeURIComponent(ref)}`)
    return null
  }

  return (
    <section className="section sc-page">
      <div className="container sc-narrow">
        <div className="sc-pay">
          <span className="sc-pay-badge">TEST</span>
          <h1 className="display">{s.payTitle}</h1>
          <p className="lead">{s.payLead}</p>
          <dl className="sc-totals">
            <div><dt>{s.order}</dt><dd>#{data.number}</dd></div>
            <div className="sc-total"><dt>{s.amount}</dt><dd>{cents(data.total_cents)}</dd></div>
          </dl>
          <div className="sc-pay-actions">
            <button type="button" className="btn btn-primary btn-block" disabled={sending} onClick={() => pay('paid')}>✓ {s.payOk}</button>
            <button type="button" className="btn btn-outline btn-block" disabled={sending} onClick={() => pay('failed')}>{s.payFail}</button>
            <button type="button" className="sc-link" disabled={sending} onClick={() => pay('canceled')}>{s.payCancel}</button>
          </div>
          {error && <p className="sc-error" role="alert">{error}</p>}
        </div>
      </div>
    </section>
  )
}

/* ---------- Bevestiging ---------- */
export function OrderPage({ hash }) {
  const { s } = useText()
  const ref = refFromHash(hash)
  const [{ status, data }] = useOrder(ref)

  if (status === 'loading') return <section className="section sc-page"><div className="container sc-narrow"><p>{s.loading}</p></div></section>
  if (status !== 'ok') return <section className="section sc-page"><div className="container sc-narrow"><p className="lead">{s.notFound}</p></div></section>

  const paid = data.payment_status === 'paid'
  const open = data.payment_status === 'open'

  return (
    <section className="section sc-page">
      <div className="container sc-narrow">
        {paid ? (
          <>
            <span className="script script-lg">{s.thanksScript}</span>
            <h1 className="display">{s.thanksTitle(data.number)}</h1>
            <p className="lead">{s.thanksBody(data.first_name)}</p>
          </>
        ) : (
          <>
            <h1 className="display">{open ? s.openTitle : s.failedTitle}</h1>
            <p className="lead">{s.failedBody}</p>
          </>
        )}
        <div className="sc-side sc-receipt">
          <h2>{s.order} #{data.number}</h2>
          <OrderItems data={data} />
          <p className="sc-test">
            {data.delivery_method === 'bezorgen' ? `${s.deliveryTo} ${data.ship_city}` : s.pickupInfo}
          </p>
        </div>
        {open && <a href={`#/shop/betalen?ref=${encodeURIComponent(ref)}`} className="btn btn-primary">{s.toPay} →</a>}
        {!paid && !open && <a href="#/shop/winkelwagen" className="btn btn-primary">{s.backToCart} →</a>}
        {paid && <a href="#/shop" className="btn btn-outline">{s.toShop} →</a>}
      </div>
    </section>
  )
}
