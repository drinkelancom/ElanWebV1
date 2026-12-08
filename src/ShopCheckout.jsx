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
    aboChoose: 'Hoe vaak wil je een case?',
    aboWeek: 'Elke week',
    aboMonth: 'Elke maand',
    aboPer: 'per levering',
    aboSave: (euroText) => `Je bespaart ${euroText} per case, verzending altijd gratis`,
    aboStart: 'Abonnement starten',
    aboPlace: 'Abonnement starten en betalen',
    aboFine: 'Geen minimale looptijd. Pauzeren, overslaan of opzeggen kan altijd.',
    aboCheckoutTitle: 'Abonnement afsluiten',
    aboLine: (f) => `Voordeelcase, 12× 500 ml · ${f === 'week' ? 'elke week' : 'elke maand'}`,
    aboFirst: 'Eerste levering',
    aboThen: (amount, f) => `Daarna ${amount} ${f === 'week' ? 'per week' : 'per maand'}, automatisch afgeschreven.`,
    aboDeliverOnly: 'Een abonnement wordt altijd thuisbezorgd, binnen Nederland.',
    aboBack: 'Terug naar het abonnement',
    aboThanksTitle: 'Je abonnement loopt',
    aboThanksBody: (name, f) => `Bedankt ${name}. De eerste case komt eraan, daarna ${f === 'week' ? 'elke week' : 'elke maand'} een nieuwe.`,
    aboNext: 'Volgende levering',
    aboManage: 'Mijn abonnement beheren',
    aboManageNote: 'Bewaar deze link: hiermee pauzeer, verzet of stop je je abonnement. Straks sturen we hem ook per mail.',
    aboFailed: 'Je abonnement is niet gestart en er is niets afgeschreven.',
    mineTitle: 'Mijn abonnement',
    mineHello: (name) => `Hoi ${name}`,
    mineStatus: { actief: 'Actief', gepauzeerd: 'Gepauzeerd', opgezegd: 'Opgezegd', mislukt: 'Niet gestart' },
    mineFrequency: 'Frequentie',
    minePrice: 'Prijs',
    mineAddress: 'Bezorgadres',
    mineAddressEdit: 'Adres wijzigen',
    mineAddressSave: 'Adres opslaan',
    mineAddressCancel: 'Annuleren',
    mineAddressNote: 'Het nieuwe adres geldt vanaf je volgende levering.',
    mineSkip: 'Volgende levering overslaan',
    minePause: 'Pauzeren',
    mineResume: 'Hervatten',
    mineCancel: 'Abonnement opzeggen',
    mineCancelAsk: 'Weet je het zeker? Je krijgt daarna geen cases meer.',
    mineCancelReason: 'Waarom stop je? (optioneel)',
    mineCancelYes: 'Ja, opzeggen',
    mineCancelNo: 'Nee, toch niet',
    minePausedNote: 'Gepauzeerd: we leveren niets tot je hervat.',
    mineCanceledNote: 'Dit abonnement is opgezegd. Je kunt altijd een nieuw abonnement starten.',
    mineDeliveries: 'Leveringen',
    mineNone: 'Nog geen leveringen.',
    mineSaved: 'Opgeslagen',
    mineNotFound: 'Dit abonnement kunnen we niet vinden. Controleer de link.',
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
    aboChoose: 'How often do you want a case?',
    aboWeek: 'Every week',
    aboMonth: 'Every month',
    aboPer: 'per delivery',
    aboSave: (euroText) => `You save ${euroText} per case, shipping always free`,
    aboStart: 'Start subscription',
    aboPlace: 'Start subscription and pay',
    aboFine: 'No minimum term. Pause, skip or cancel at any time.',
    aboCheckoutTitle: 'Start your subscription',
    aboLine: (f) => `Value case, 12× 500 ml · ${f === 'week' ? 'every week' : 'every month'}`,
    aboFirst: 'First delivery',
    aboThen: (amount, f) => `Then ${amount} ${f === 'week' ? 'per week' : 'per month'}, charged automatically.`,
    aboDeliverOnly: 'Subscriptions are always delivered to your door, within the Netherlands.',
    aboBack: 'Back to the subscription',
    aboThanksTitle: 'Your subscription is running',
    aboThanksBody: (name, f) => `Thank you ${name}. Your first case is on its way, then a new one ${f === 'week' ? 'every week' : 'every month'}.`,
    aboNext: 'Next delivery',
    aboManage: 'Manage my subscription',
    aboManageNote: 'Keep this link: use it to pause, move or stop your subscription. We will also email it to you later.',
    aboFailed: 'Your subscription has not started and nothing was charged.',
    mineTitle: 'My subscription',
    mineHello: (name) => `Hi ${name}`,
    mineStatus: { actief: 'Active', gepauzeerd: 'Paused', opgezegd: 'Cancelled', mislukt: 'Not started' },
    mineFrequency: 'Frequency',
    minePrice: 'Price',
    mineAddress: 'Delivery address',
    mineAddressEdit: 'Change address',
    mineAddressSave: 'Save address',
    mineAddressCancel: 'Cancel',
    mineAddressNote: 'The new address applies from your next delivery.',
    mineSkip: 'Skip next delivery',
    minePause: 'Pause',
    mineResume: 'Resume',
    mineCancel: 'Cancel subscription',
    mineCancelAsk: 'Are you sure? You will not receive any more cases.',
    mineCancelReason: 'Why are you stopping? (optional)',
    mineCancelYes: 'Yes, cancel',
    mineCancelNo: 'No, keep it',
    minePausedNote: 'Paused: we deliver nothing until you resume.',
    mineCanceledNote: 'This subscription has been cancelled. You can always start a new one.',
    mineDeliveries: 'Deliveries',
    mineNone: 'No deliveries yet.',
    mineSaved: 'Saved',
    mineNotFound: 'We cannot find this subscription. Please check the link.',
  },
}

function useText() {
  const { lang, t } = useLang()
  return { s: TEXT[lang] || TEXT.nl, t }
}

const cents = (c) => euro((c || 0) / 100)
const dateText = (d, lang) => (d ? new Date(d).toLocaleDateString(lang === 'en' ? 'en-GB' : 'nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }) : '')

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

function Totals({ subtotal, discount, freeShipping = false }) {
  const { s } = useText()
  const free = freeShipping || subtotal >= FREE_SHIPPING_FROM || discount?.shippingDiscount > 0 || (discount && discount.shipping === 0)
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
function DiscountField({ discount, setDiscount, lines, email, delivery, abo = null }) {
  const { s } = useText()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const items = lines.map((l) => ({ slug: l.slug, qty: l.qty }))
  const itemsKey = JSON.stringify(items) + (abo || '')

  const check = async (value) => {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/shop-order?actie=korting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(abo ? { code: value, type: 'abonnement', frequency: abo, email } : { code: value, items, email, delivery }),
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

export function CheckoutPage({ abo = null }) {
  const { s } = useText()
  const cartLines = useCartLines()
  const aboPrice = productMeta['elan-abo']?.price || 0
  const { lines, subtotal } = abo
    ? { lines: [{ slug: 'elan-abo', name: s.aboLine(abo), qty: 1, line: aboPrice }], subtotal: aboPrice }
    : cartLines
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
          ...(abo ? { type: 'abonnement', frequency: abo } : { items: lines.map((l) => ({ slug: l.slug, qty: l.qty })) }),
          customer: { email: form.email, firstName: form.firstName, lastName: form.lastName, phone: form.phone },
          delivery: abo ? 'bezorgen' : form.delivery,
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

  const bezorgen = abo || form.delivery === 'bezorgen'

  return (
    <section className="section sc-page">
      <div className="container">
        {abo
          ? <a href="#/shop/elan-abo" className="shop-back">← {s.aboBack}</a>
          : <a href="#/shop/winkelwagen" className="shop-back">← {s.backToCart}</a>}
        <h1 className="display sc-title">{abo ? s.aboCheckoutTitle : s.checkoutTitle}</h1>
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
              <legend>{abo ? s.deliver : s.deliveryTitle}</legend>
              {abo ? <p className="sc-hint">{s.aboDeliverOnly}</p> : (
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
              )}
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
            <DiscountField discount={discount} setDiscount={setDiscount} lines={lines} email={form.email} delivery={form.delivery} abo={abo} />
            <Totals subtotal={subtotal} discount={discount} freeShipping={!!abo} />
            {abo && <p className="sc-abo-then">{s.aboThen(euro(aboPrice), abo)}</p>}
            <button type="submit" className="btn btn-primary btn-block" disabled={status === 'sending'}>
              {status === 'sending' ? s.placing : `${abo ? s.aboPlace : s.placeOrder} · ${discount ? cents(discount.total) : euro(subtotal)}`}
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
      if (outcome === 'paid' && !data.frequency) cart.clear()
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
  const { lang } = useLang()
  const ref = refFromHash(hash)
  const [{ status, data }] = useOrder(ref)

  if (status === 'loading') return <section className="section sc-page"><div className="container sc-narrow"><p>{s.loading}</p></div></section>
  if (status !== 'ok') return <section className="section sc-page"><div className="container sc-narrow"><p className="lead">{s.notFound}</p></div></section>

  const abo = !!data.frequency
  const paid = data.payment_status === 'paid'
  const open = data.payment_status === 'open'

  return (
    <section className="section sc-page">
      <div className="container sc-narrow">
        {paid && abo ? (
          <>
            <span className="script script-lg">{s.thanksScript}</span>
            <h1 className="display">{s.aboThanksTitle}</h1>
            <p className="lead">{s.aboThanksBody(data.first_name, data.frequency)}</p>
          </>
        ) : paid ? (
          <>
            <span className="script script-lg">{s.thanksScript}</span>
            <h1 className="display">{s.thanksTitle(data.number)}</h1>
            <p className="lead">{s.thanksBody(data.first_name)}</p>
          </>
        ) : (
          <>
            <h1 className="display">{open ? s.openTitle : s.failedTitle}</h1>
            <p className="lead">{abo && !open ? s.aboFailed : s.failedBody}</p>
          </>
        )}
        {paid && data.manage_token && (
          <div className="sc-abo-box">
            <p><strong>{s.aboNext}:</strong> {dateText(data.next_delivery, lang)}</p>
            <a href={`#/shop/mijn-abonnement?t=${encodeURIComponent(data.manage_token)}`} className="btn btn-primary">{s.aboManage} →</a>
            <small>{s.aboManageNote}</small>
          </div>
        )}
        <div className="sc-side sc-receipt">
          <h2>{s.order} #{data.number}</h2>
          <OrderItems data={data} />
          <p className="sc-test">
            {data.delivery_method === 'bezorgen' ? `${s.deliveryTo} ${data.ship_city}` : s.pickupInfo}
          </p>
        </div>
        {open && <a href={`#/shop/betalen?ref=${encodeURIComponent(ref)}`} className="btn btn-primary">{s.toPay} →</a>}
        {!paid && !open && (abo
          ? <a href={`#/shop/abonnement?f=${data.frequency}`} className="btn btn-primary">{s.aboBack} →</a>
          : <a href="#/shop/winkelwagen" className="btn btn-primary">{s.backToCart} →</a>)}
        {paid && <a href="#/shop" className="btn btn-outline">{s.toShop} →</a>}
      </div>
    </section>
  )
}

/* ---------- Abonnement: koopblok op de productpagina ---------- */
export function AboBuyBlock({ product }) {
  const { s } = useText()
  const [f, setF] = useState('maand')
  const casePrice = productMeta['elan-case-12']?.price || 0
  const save = Math.max(0, casePrice - product.price)
  return (
    <div className="buy-block sc-buy sc-abo-buy">
      <p className="sc-abo-q">{s.aboChoose}</p>
      <div className="sc-options sc-abo-options">
        {[['week', s.aboWeek], ['maand', s.aboMonth]].map(([key, label]) => (
          <label key={key} className={`sc-option ${f === key ? 'is-on' : ''}`}>
            <input type="radio" name="abo-frequency" value={key} checked={f === key} onChange={() => setF(key)} />
            <span><strong>{label}</strong><small>{euro(product.price)} {s.aboPer}</small></span>
          </label>
        ))}
      </div>
      {save > 0 && <p className="sc-abo-save">✓ {s.aboSave(euro(save))}</p>}
      <a href={`#/shop/abonnement?f=${f}`} className="btn btn-primary btn-block">{s.aboStart} · {euro(product.price)}</a>
      <p className="sc-abo-fine">{s.aboFine}</p>
    </div>
  )
}

/* ---------- Abonnement afsluiten: #/shop/abonnement?f=week|maand ---------- */
export function AboCheckoutPage({ hash }) {
  const f = new URLSearchParams(hash.split('?')[1] || '').get('f') === 'week' ? 'week' : 'maand'
  return <CheckoutPage key={f} abo={f} />
}

/* Adres wijzigen in Mijn abonnement, met dezelfde automatische aanvulling als bij afrekenen. */
function AddressForm({ initial, busy, errors, onSave, onCancel }) {
  const { s } = useText()
  const [a, setA] = useState(initial)
  const set = (k) => (e) => setA((x) => ({ ...x, [k]: e.target.value }))
  useAddressLookup(a.postcode, a.houseNumber, (found) => setA((x) => ({ ...x, ...found })))
  return (
    <form className="sc-form sc-mine-address" onSubmit={(e) => { e.preventDefault(); onSave(a) }} noValidate>
      <div className="sc-row sc-row-3">
        <Field label={s.postcode} autoComplete="postal-code" value={a.postcode} onChange={set('postcode')} error={errors.postcode} />
        <Field label={s.houseNumber} inputMode="numeric" value={a.houseNumber} onChange={set('houseNumber')} error={errors.houseNumber} />
        <Field label={s.addition} value={a.addition} onChange={set('addition')} />
      </div>
      <div className="sc-row">
        <Field label={s.street} autoComplete="address-line1" value={a.street} onChange={set('street')} error={errors.street} />
        <Field label={s.city} autoComplete="address-level2" value={a.city} onChange={set('city')} error={errors.city} />
      </div>
      <p className="sc-test">{s.mineAddressNote}</p>
      <div className="sc-mine-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>{s.mineAddressSave}</button>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={onCancel}>{s.mineAddressCancel}</button>
      </div>
    </form>
  )
}

/* ---------- Mijn abonnement: #/shop/mijn-abonnement?t=… ---------- */
export function ManagePage({ hash }) {
  const { s } = useText()
  const { lang } = useLang()
  const token = new URLSearchParams(hash.split('?')[1] || '').get('t')
  const [state, setState] = useState({ status: 'loading', data: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [editing, setEditing] = useState(false)
  const [fields, setFields] = useState({})

  useEffect(() => {
    if (!token) { setState({ status: 'missing', data: null }); return }
    fetch(`/api/shop-abonnement?t=${encodeURIComponent(token)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setState({ status: 'ok', data }))
      .catch(() => setState({ status: 'missing', data: null }))
  }, [token])

  const act = async (actie, extra = {}) => {
    setBusy(true); setError(''); setSaved(false); setFields({})
    try {
      const res = await fetch('/api/shop-abonnement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ t: token, actie, ...extra }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setFields(data.fields || {}); throw new Error(data.error || s.error) }
      setState({ status: 'ok', data })
      setSaved(true)
      setAsking(false)
      setEditing(false)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  if (state.status === 'loading') return <section className="section sc-page"><div className="container sc-narrow"><p>{s.loading}</p></div></section>
  if (state.status !== 'ok') return <section className="section sc-page"><div className="container sc-narrow"><p className="lead">{s.mineNotFound}</p></div></section>

  const d = state.data
  const live = d.status === 'actief' || d.status === 'gepauzeerd'
  const address = [`${d.ship_street} ${d.ship_house_number}${d.ship_house_addition ? ' ' + d.ship_house_addition : ''}`, `${String(d.ship_postcode || '').replace(/^(\d{4})([A-Z]{2})$/, '$1 $2')} ${d.ship_city}`]

  return (
    <section className="section sc-page">
      <div className="container sc-narrow">
        <span className="script script-lg">{s.mineHello(d.first_name)}</span>
        <h1 className="display">{s.mineTitle}</h1>
        <div className="sc-side sc-receipt sc-mine">
          <div className="sc-mine-head">
            <strong>{d.product_name}</strong>
            <span className={`sc-mine-status is-${d.status}`}>{s.mineStatus[d.status] || d.status}</span>
          </div>
          <dl className="sc-totals">
            {d.status === 'actief' && <div><dt>{s.aboNext}</dt><dd>{dateText(d.next_delivery, lang)}</dd></div>}
            <div><dt>{s.minePrice}</dt><dd>{cents(d.price_cents)} {s.aboPer}</dd></div>
            <div>
              <dt>{s.mineAddress}</dt>
              <dd className="sc-mine-addr">
                {address[0]}<br />{address[1]}
                {live && !editing && <><br /><button type="button" className="sc-link" onClick={() => { setEditing(true); setSaved(false) }}>{s.mineAddressEdit}</button></>}
              </dd>
            </div>
          </dl>
          {editing && (
            <AddressForm
              busy={busy}
              errors={fields}
              initial={{ postcode: d.ship_postcode || '', houseNumber: d.ship_house_number || '', addition: d.ship_house_addition || '', street: d.ship_street || '', city: d.ship_city || '' }}
              onSave={(adres) => act('adres', { adres })}
              onCancel={() => { setEditing(false); setFields({}); setError('') }}
            />
          )}
          {d.status === 'gepauzeerd' && <p className="sc-note">{s.minePausedNote}</p>}
          {d.status === 'opgezegd' && <p className="sc-note">{s.mineCanceledNote}</p>}

          {live && (
            <>
              <fieldset className="sc-mine-freq" disabled={busy}>
                <legend>{s.mineFrequency}</legend>
                <div className="sc-options sc-abo-options">
                  {[['week', s.aboWeek], ['maand', s.aboMonth]].map(([key, label]) => (
                    <label key={key} className={`sc-option ${d.frequency === key ? 'is-on' : ''}`}>
                      <input type="radio" name="mine-frequency" value={key} checked={d.frequency === key} onChange={() => act('frequentie', { frequentie: key })} />
                      <span><strong>{label}</strong></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="sc-mine-actions">
                {d.status === 'actief' && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => act('overslaan')}>{s.mineSkip}</button>}
                {d.status === 'actief' && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => act('pauzeren')}>{s.minePause}</button>}
                {d.status === 'gepauzeerd' && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('hervatten')}>{s.mineResume}</button>}
              </div>
              {!asking ? (
                <button type="button" className="sc-link" onClick={() => setAsking(true)}>{s.mineCancel}</button>
              ) : (
                <div className="sc-mine-cancel">
                  <p>{s.mineCancelAsk}</p>
                  <label className="sc-field"><span>{s.mineCancelReason}</span>
                    <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
                  </label>
                  <div className="sc-mine-actions">
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setAsking(false)}>{s.mineCancelNo}</button>
                    <button type="button" className="btn btn-outline" disabled={busy} onClick={() => act('opzeggen', { reden: reason })}>{s.mineCancelYes}</button>
                  </div>
                </div>
              )}
            </>
          )}
          {saved && <p className="sc-added" role="status">✓ {s.mineSaved}</p>}
          {error && <p className="sc-error" role="alert">{error}</p>}
          {d.status === 'opgezegd' && <a href="#/shop/elan-abo" className="btn btn-primary">{s.aboStart} →</a>}
        </div>

        <div className="sc-side sc-receipt">
          <h2>{s.mineDeliveries}</h2>
          {d.leveringen.length ? (
            <ul className="sc-mini">
              {d.leveringen.map((o) => (
                <li key={o.number}><span>#{o.number} · {new Date(o.created_at).toLocaleDateString(lang === 'en' ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'short', year: 'numeric' })}</span><span>{cents(o.total_cents)}</span></li>
              ))}
            </ul>
          ) : <p className="sc-test">{s.mineNone}</p>}
        </div>
      </div>
    </section>
  )
}
