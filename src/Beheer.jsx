/* Beheer van de webshop (fase 2), alleen in de testomgeving.
 *
 * Routes: #/beheer, #/beheer/bestellingen, #/beheer/bestelling/<nummer>,
 *         #/beheer/klanten, #/beheer/klant/<id>, #/beheer/voorraad,
 *         #/beheer/start (account aanmaken met de aanmeldsleutel)
 *
 * Alleen Nederlands: dit is voor Bryan en Isabel, niet voor klanten.
 */

import { useCallback, useEffect, useState } from 'react'

const API = '/api/beheer'

async function api(actie, { method = 'GET', body, params = {} } = {}) {
  const qs = new URLSearchParams({ actie, ...params }).toString()
  const res = await fetch(`${API}?${qs}`, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-Beheer': '1' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || 'Er ging iets mis')
    err.status = res.status
    err.fields = data.fields
    throw err
  }
  return data
}

const eur = (c) => '€ ' + ((c || 0) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const postcode = (p) => String(p || '').replace(/^(\d{4})\s?([A-Za-z]{2})$/, (_, n, l) => `${n} ${l.toUpperCase()}`)
const datum = (d) => (d ? new Date(d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const tijd = (d) => (d ? new Date(d).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

const STATUS = {
  open: { label: 'Wacht op betaling', cls: 'st-open' },
  betaald: { label: 'Betaald', cls: 'st-betaald' },
  ingepakt: { label: 'Ingepakt', cls: 'st-ingepakt' },
  verzonden: { label: 'Verzonden', cls: 'st-verzonden' },
  geleverd: { label: 'Geleverd', cls: 'st-geleverd' },
  geannuleerd: { label: 'Geannuleerd', cls: 'st-geannuleerd' },
  terugbetaald: { label: 'Terugbetaald', cls: 'st-terug' },
}

const ACTION = {
  ingepakt: 'Markeer als ingepakt',
  verzonden: 'Markeer als verzonden',
  geleverd: 'Markeer als geleverd',
  betaald: 'Terug naar betaald',
  geannuleerd: 'Annuleren',
}

function Status({ s }) {
  const st = STATUS[s] || { label: s, cls: '' }
  return <span className={`bh-status ${st.cls}`}>{st.label}</span>
}

/* Laadt data en houdt fout/laden bij; reload() haalt opnieuw op. */
function useData(actie, params) {
  const key = JSON.stringify(params || {})
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true }))
    api(actie, { params: params || {} })
      .then((data) => setState({ loading: false, data, error: '' }))
      .catch((e) => setState({ loading: false, data: null, error: e.message }))
  }, [actie, key])
  useEffect(load, [load])
  return [state, load, (data) => setState({ loading: false, data, error: '' })]
}

function Loading({ state, children }) {
  if (state.loading && !state.data) return <p className="bh-muted">Laden…</p>
  if (state.error) return <p className="bh-error">{state.error}</p>
  return children(state.data)
}

/* ---------- Inloggen en aanmelden ---------- */

function Field({ label, error, ...props }) {
  return (
    <label className="bh-field">
      <span>{label}</span>
      <input {...props} aria-invalid={error ? 'true' : undefined} />
      {error && <small className="bh-error">{error}</small>}
    </label>
  )
}

function AuthScreen({ mode, setMode, onDone, canStart }) {
  const [form, setForm] = useState({ key: '', name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const start = mode === 'start'

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError(''); setFields({})
    try {
      const data = await api(start ? 'start' : 'login', { method: 'POST', body: form })
      onDone(data.me)
    } catch (err) {
      setError(err.message); setFields(err.fields || {})
    } finally { setBusy(false) }
  }

  return (
    <div className="bh-auth">
      <form className="bh-card bh-auth-card" onSubmit={submit}>
        <img src="/elan-logo-black.svg" alt="ÉLAN" className="bh-auth-logo" onError={(e) => { e.currentTarget.style.display = 'none' }} />
        <h1>{start ? 'Account aanmaken' : 'Beheer'}</h1>
        <p className="bh-muted">Testomgeving · alleen voor Bryan en Isabel</p>
        {start && <Field label="Aanmeldsleutel (uit Vercel)" type="password" value={form.key} onChange={set('key')} autoComplete="off" required />}
        {start && <Field label="Je naam" value={form.name} onChange={set('name')} error={fields.name} autoComplete="name" required />}
        <Field label="E-mailadres" type="email" value={form.email} onChange={set('email')} error={fields.email} autoComplete="username" required />
        <Field label={start ? 'Kies een wachtwoord (min. 10 tekens)' : 'Wachtwoord'} type="password" value={form.password} onChange={set('password')} error={fields.password} autoComplete={start ? 'new-password' : 'current-password'} required />
        {error && <p className="bh-error" role="alert">{error}</p>}
        <button className="bh-btn bh-btn-primary" disabled={busy}>{busy ? 'Even geduld…' : start ? 'Account aanmaken' : 'Inloggen'}</button>
        {start
          ? <button type="button" className="bh-link" onClick={() => setMode('login')}>Ik heb al een account</button>
          : canStart && <button type="button" className="bh-link" onClick={() => setMode('start')}>Nog geen account? Aanmaken</button>}
      </form>
    </div>
  )
}

/* ---------- Layout ---------- */

const NAV = [
  ['#/beheer', 'Overzicht', (r) => r === ''],
  ['#/beheer/bestellingen', 'Bestellingen', (r) => r.startsWith('bestelling')],
  ['#/beheer/klanten', 'Klanten', (r) => r.startsWith('klant')],
  ['#/beheer/abonnementen', 'Abonnementen', (r) => r.startsWith('abonnement')],
  ['#/beheer/voorraad', 'Voorraad', (r) => r === 'voorraad'],
  ['#/beheer/kortingscodes', 'Kortingscodes', (r) => r === 'kortingscodes'],
]

function Layout({ route, me, onLogout, children }) {
  return (
    <div className="bh">
      <aside className="bh-nav">
        <a href="#/beheer" className="bh-brand">ÉLAN <small>beheer</small></a>
        <nav>
          {NAV.map(([href, label, active]) => (
            <a key={href} href={href} className={active(route) ? 'is-on' : ''} aria-current={active(route) ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        <div className="bh-me">
          <span>{me.name}</span>
          <button type="button" className="bh-link" onClick={onLogout}>Uitloggen</button>
        </div>
      </aside>
      <main className="bh-main">
        <p className="bh-testbar">Testomgeving · alle bestellingen en betalingen zijn nep</p>
        {children}
      </main>
    </div>
  )
}

/* ---------- Overzicht ---------- */

function Overzicht() {
  const [state] = useData('overzicht')
  return (
    <>
      <h1 className="bh-h1">Overzicht</h1>
      <Loading state={state}>
        {({ kpi, voorraad, laatste }) => (
          <>
            {(kpi.te_inpakken > 0 || kpi.te_verzenden > 0) && (
              <a href="#/beheer/bestellingen?status=betaald" className="bh-alert">
                {kpi.te_inpakken} {kpi.te_inpakken === 1 ? 'bestelling wacht' : 'bestellingen wachten'} op inpakken
                {kpi.te_verzenden > 0 && `, ${kpi.te_verzenden} ingepakt en klaar om te verzenden`} →
              </a>
            )}
            <div className="bh-kpis">
              <div className="bh-card"><span>Omzet vandaag</span><strong>{eur(kpi.omzet_vandaag)}</strong></div>
              <div className="bh-card"><span>Omzet 7 dagen</span><strong>{eur(kpi.omzet_7d)}</strong><small>{kpi.bestellingen_7d} bestellingen</small></div>
              <div className="bh-card"><span>Omzet 30 dagen</span><strong>{eur(kpi.omzet_30d)}</strong><small>{kpi.bestellingen_30d} bestellingen</small></div>
              <div className="bh-card"><span>Gem. bestelwaarde (30 d)</span><strong>{kpi.bestellingen_30d ? eur(Math.round(kpi.omzet_30d / kpi.bestellingen_30d)) : '–'}</strong></div>
            </div>
            <a href="#/beheer/abonnementen" className="bh-kpis bh-kpis-link">
              <div className="bh-card"><span>Actieve abonnementen</span><strong>{kpi.abo.actief}</strong>{kpi.abo.gepauzeerd > 0 && <small>{kpi.abo.gepauzeerd} gepauzeerd</small>}</div>
              <div className="bh-card"><span>Abonnementen per maand</span><strong>{eur(kpi.abo.per_maand)}</strong><small>terugkerende omzet</small></div>
              <div className="bh-card"><span>Leveringen vandaag</span><strong>{kpi.abo.vandaag}</strong><small>nog aan te maken</small></div>
              <div className="bh-card"><span>Leveringen komende 7 d</span><strong>{kpi.abo.week}</strong></div>
            </a>
            <div className="bh-two">
              <section className="bh-card">
                <div className="bh-card-head"><h2>Laatste bestellingen</h2><a href="#/beheer/bestellingen">Alle bestellingen →</a></div>
                <OrderTable rows={laatste} compact />
              </section>
              <section className="bh-card">
                <div className="bh-card-head"><h2>Voorraad</h2><a href="#/beheer/voorraad">Aanpassen →</a></div>
                <StockList rows={voorraad.filter((p) => p.sold_online)} />
              </section>
            </div>
          </>
        )}
      </Loading>
    </>
  )
}

function StockList({ rows }) {
  return (
    <ul className="bh-stock">
      {rows.map((p) => {
        const low = p.voorraad <= p.low_stock_threshold
        return (
          <li key={p.slug} className={low ? 'is-low' : ''}>
            <span>{p.name}</span>
            <strong>{p.voorraad}</strong>
            <small>{low ? `onder de ondergrens van ${p.low_stock_threshold}` : `ondergrens ${p.low_stock_threshold}`}</small>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- Bestellingen ---------- */

function OrderTable({ rows, compact }) {
  if (!rows.length) return <p className="bh-muted">Nog geen bestellingen.</p>
  return (
    <div className="bh-table-wrap">
      <table className="bh-table">
        <thead>
          <tr><th>Nr.</th><th>Klant</th>{!compact && <th>Artikelen</th>}<th>Datum</th><th>Status</th><th className="num">Totaal</th></tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.number}>
              <td><a href={`#/beheer/bestelling/${o.number}`}>#{o.number}</a></td>
              <td>{o.klant}{!compact && <small>{o.email}</small>}</td>
              {!compact && <td>{o.artikelen}</td>}
              <td>{tijd(o.created_at)}</td>
              <td><Status s={o.status} /></td>
              <td className="num">{eur(o.total_cents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Bestellingen({ query }) {
  const [status, setStatus] = useState(query.get('status') || '')
  const [q, setQ] = useState('')
  const [zoek, setZoek] = useState('')
  const [state] = useData('bestellingen', { status, q: zoek })
  useEffect(() => { const t = setTimeout(() => setZoek(q), 300); return () => clearTimeout(t) }, [q])

  return (
    <>
      <h1 className="bh-h1">Bestellingen</h1>
      <div className="bh-filters">
        <div className="bh-tabs" role="tablist">
          {[['', 'Alle'], ['betaald', 'Inpakken'], ['ingepakt', 'Verzenden'], ['verzonden', 'Onderweg'], ['geleverd', 'Geleverd'], ['open', 'Niet betaald'], ['geannuleerd', 'Geannuleerd'], ['terugbetaald', 'Terugbetaald']].map(([v, l]) => (
            <button key={v} type="button" role="tab" aria-selected={status === v} className={status === v ? 'is-on' : ''} onClick={() => setStatus(v)}>{l}</button>
          ))}
        </div>
        <input className="bh-search" type="search" placeholder="Zoek op naam, e-mail of nummer" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <section className="bh-card"><Loading state={state}>{(rows) => <OrderTable rows={rows} />}</Loading></section>
    </>
  )
}

function Bestelling({ nummer, me }) {
  const [state, , setData] = useData('bestelling', { nummer })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [restock, setRestock] = useState(true)

  const post = async (actie, body) => {
    setBusy(true); setError('')
    try { setData(await api(actie, { method: 'POST', body: { nummer, ...body } })); return true }
    catch (e) { setError(e.message); return false }
    finally { setBusy(false) }
  }

  return (
    <>
      <a href="#/beheer/bestellingen" className="bh-back">← Bestellingen</a>
      <Loading state={state}>
        {(o) => {
          const paid = ['betaald', 'ingepakt', 'verzonden', 'geleverd'].includes(o.status)
          const pay = o.payments[o.payments.length - 1]
          return (
            <>
              <div className="bh-detail-head">
                <div>
                  <h1 className="bh-h1">Bestelling #{o.number} <Status s={o.status} /></h1>
                  <p className="bh-muted">
                    {tijd(o.created_at)} · {o.subscription_id ? <a href={`#/beheer/abonnement/${o.subscription_id}`}>levering van abonnement →</a> : 'via de webshop'}{o.test_mode ? ' · test' : ''}
                  </p>
                </div>
                <div className="bh-actions">
                  {o.next.map((s) => (
                    <button key={s} type="button" className={`bh-btn ${s === 'geannuleerd' || s === 'betaald' ? '' : 'bh-btn-primary'}`} disabled={busy} onClick={() => post('status', { status: s })}>
                      {ACTION[s] || s}
                    </button>
                  ))}
                </div>
              </div>
              {error && <p className="bh-error" role="alert">{error}</p>}

              <div className="bh-two bh-two-detail">
                <div className="bh-col">
                  <section className="bh-card">
                    <h2>Artikelen</h2>
                    <ul className="bh-items">
                      {o.items.map((i) => (
                        <li key={i.sku}>
                          <span><strong>{i.name}</strong><small>{i.sku} · {i.quantity} × {eur(i.unit_price_cents)}</small></span>
                          <span>{eur(i.line_total_cents)}</span>
                        </li>
                      ))}
                    </ul>
                    <dl className="bh-sum">
                      <div><dt>Subtotaal</dt><dd>{eur(o.subtotal_cents)}</dd></div>
                      {o.discount_code && (
                        <div><dt>Korting <a href="#/beheer/kortingscodes" className="bh-code">{o.discount_code}</a></dt><dd>{o.discount_cents ? `− ${eur(o.discount_cents)}` : 'gratis verzending'}</dd></div>
                      )}
                      <div><dt>Verzending</dt><dd>{o.shipping_cents ? eur(o.shipping_cents) : 'Gratis'}</dd></div>
                      <div><dt>Btw 9% (inbegrepen)</dt><dd>{eur(o.vat_cents)}</dd></div>
                      <div className="bh-sum-total"><dt>Totaal</dt><dd>{eur(o.total_cents)}</dd></div>
                    </dl>
                  </section>

                  <section className="bh-card">
                    <h2>Tijdlijn</h2>
                    <form className="bh-note" onSubmit={async (e) => { e.preventDefault(); if (await post('notitie', { notitie: note })) setNote('') }}>
                      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Interne notitie toevoegen (alleen voor jullie)" />
                      <button className="bh-btn" disabled={busy || !note.trim()}>Toevoegen</button>
                    </form>
                    <ol className="bh-timeline">
                      {o.events.map((ev, n) => (
                        <li key={n} className={ev.type === 'notitie' ? 'is-note' : ''}>
                          <span>{ev.message}{ev.created_by && <small> · {ev.created_by === me.name ? 'jij' : ev.created_by}</small>}</span>
                          <time>{tijd(ev.created_at)}</time>
                        </li>
                      ))}
                    </ol>
                  </section>
                </div>

                <div className="bh-col">
                  <section className="bh-card">
                    <h2>Klant</h2>
                    <p><strong>{o.first_name} {o.last_name}</strong></p>
                    <p><a href={`mailto:${o.email}`}>{o.email}</a></p>
                    {o.phone && <p>{o.phone}</p>}
                    <p className="bh-muted">{o.klant_bestellingen > 0 ? `${o.klant_bestellingen}e bestelling · ` : ''}totaal besteed {eur(o.klant_besteed)}{o.newsletter ? ' · nieuwsbrief ja' : ''}</p>
                    <a href={`#/beheer/klant/${o.customer_id}`}>Klantkaart openen →</a>
                  </section>
                  <section className="bh-card">
                    <h2>{o.delivery_method === 'bezorgen' ? 'Bezorging' : 'Ophalen'}</h2>
                    {o.delivery_method === 'bezorgen' ? (
                      <p>{o.ship_name}<br />{o.ship_street} {o.ship_house_number}{o.ship_house_addition ? ` ${o.ship_house_addition}` : ''}<br />{postcode(o.ship_postcode)} {o.ship_city}<br />Nederland</p>
                    ) : <p>Klant haalt op; adres en tijd per mail afspreken.</p>}
                    <p className="bh-muted">Verzendlabel en track & trace komen in fase 4.</p>
                  </section>
                  <section className="bh-card">
                    <h2>Betaling</h2>
                    {pay ? (
                      <>
                        <p>{pay.provider === 'nep' ? 'Nagebootst' : pay.provider} · {{ open: 'open', paid: 'gelukt', failed: 'mislukt', canceled: 'afgebroken', refunded: 'terugbetaald' }[pay.status] || pay.status}</p>
                        <p className="bh-muted bh-mono">{pay.provider_ref.slice(0, 14)}…</p>
                      </>
                    ) : <p className="bh-muted">Geen betaling</p>}
                    {paid && (
                      <div className="bh-refund">
                        <label className="bh-check"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> Voorraad terugboeken</label>
                        <button type="button" className="bh-btn bh-btn-danger" disabled={busy}
                          onClick={() => { if (window.confirm(`Bestelling #${o.number} (${eur(o.total_cents)}) terugbetalen?`)) post('terugbetalen', { voorraadTerug: restock }) }}>
                          Terugbetalen
                        </button>
                      </div>
                    )}
                    <p className="bh-muted">Factuur (PDF) komt in fase 3.</p>
                  </section>
                </div>
              </div>
            </>
          )
        }}
      </Loading>
    </>
  )
}

/* ---------- Klanten ---------- */

function Klanten() {
  const [q, setQ] = useState('')
  const [zoek, setZoek] = useState('')
  const [state] = useData('klanten', { q: zoek })
  useEffect(() => { const t = setTimeout(() => setZoek(q), 300); return () => clearTimeout(t) }, [q])
  return (
    <>
      <div className="bh-detail-head">
        <h1 className="bh-h1">Klanten</h1>
        <a className="bh-btn" href={`${API}?actie=klanten-csv`}>Exporteren (CSV)</a>
      </div>
      <div className="bh-filters"><input className="bh-search" type="search" placeholder="Zoek op naam of e-mail" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <section className="bh-card">
        <Loading state={state}>
          {(rows) => rows.length ? (
            <div className="bh-table-wrap">
              <table className="bh-table">
                <thead><tr><th>Naam</th><th>E-mail</th><th className="num">Bestellingen</th><th className="num">Besteed</th><th>Laatste bestelling</th><th>Nieuwsbrief</th></tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td><a href={`#/beheer/klant/${c.id}`}>{c.first_name} {c.last_name}</a></td>
                      <td>{c.email}</td>
                      <td className="num">{c.bestellingen}</td>
                      <td className="num">{eur(c.besteed)}</td>
                      <td>{datum(c.laatste)}</td>
                      <td>{c.newsletter ? 'ja' : 'nee'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="bh-muted">Geen klanten gevonden.</p>}
        </Loading>
      </section>
    </>
  )
}

function Klant({ id }) {
  const [state] = useData('klant', { id })
  return (
    <>
      <a href="#/beheer/klanten" className="bh-back">← Klanten</a>
      <Loading state={state}>
        {(k) => (
          <>
            <h1 className="bh-h1">{k.first_name} {k.last_name}</h1>
            <div className="bh-two bh-two-detail">
              <section className="bh-card">
                <h2>Bestellingen</h2>
                {k.bestellingen.length ? (
                  <div className="bh-table-wrap">
                    <table className="bh-table">
                      <thead><tr><th>Nr.</th><th>Datum</th><th>Adres</th><th>Status</th><th className="num">Totaal</th></tr></thead>
                      <tbody>
                        {k.bestellingen.map((o) => (
                          <tr key={o.number}>
                            <td><a href={`#/beheer/bestelling/${o.number}`}>#{o.number}</a></td>
                            <td>{datum(o.created_at)}</td>
                            <td>{o.delivery_method === 'bezorgen' ? `${o.ship_street} ${o.ship_house_number}${o.ship_house_addition ? ' ' + o.ship_house_addition : ''}, ${o.ship_city}` : 'Ophalen'}</td>
                            <td><Status s={o.status} /></td>
                            <td className="num">{eur(o.total_cents)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="bh-muted">Nog geen bestellingen.</p>}
              </section>
              <section className="bh-card">
                <h2>Gegevens</h2>
                <p><a href={`mailto:${k.email}`}>{k.email}</a></p>
                {k.phone && <p>{k.phone}</p>}
                <p className="bh-muted">Klant sinds {datum(k.created_at)}</p>
                <p className="bh-muted">Nieuwsbrief: {k.newsletter ? 'ja' : 'nee'}</p>
              </section>
            </div>
          </>
        )}
      </Loading>
    </>
  )
}

/* ---------- Voorraad ---------- */

const REDEN = { inkoop: 'Inkoop', verkoop: 'Verkoop', correctie: 'Correctie', retour: 'Retour' }

function Voorraad() {
  const [state, , setData] = useData('voorraad')
  const [form, setForm] = useState({ product: 'elan-case-12', reden: 'inkoop', aantal: '', partij: '', tht: '', notitie: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      setData(await api('voorraad', { method: 'POST', body: { ...form, aantal: Number(form.aantal) } }))
      setForm((f) => ({ ...f, aantal: '', partij: '', tht: '', notitie: '' }))
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  const threshold = async (product, value) => {
    try { setData(await api('ondergrens', { method: 'POST', body: { product, drempel: Number(value) } })) }
    catch (err) { setError(err.message) }
  }

  return (
    <>
      <h1 className="bh-h1">Voorraad</h1>
      <Loading state={state}>
        {({ producten, mutaties }) => (
          <>
            <section className="bh-card">
              <div className="bh-table-wrap">
                <table className="bh-table">
                  <thead><tr><th>Product</th><th>Online</th><th className="num">Voorraad</th><th>Ondergrens</th></tr></thead>
                  <tbody>
                    {producten.map((p) => (
                      <tr key={p.slug} className={p.sold_online && p.voorraad <= p.low_stock_threshold ? 'is-low' : ''}>
                        <td><strong>{p.name}</strong><small>{p.sku}</small></td>
                        <td>{p.sold_online ? 'ja' : p.active ? 'nee, alleen winkels' : 'nog niet in verkoop'}</td>
                        <td className="num"><strong>{p.voorraad}</strong></td>
                        <td>
                          <input className="bh-small-input" type="number" min="0" defaultValue={p.low_stock_threshold}
                            aria-label={`Ondergrens ${p.name}`} onBlur={(e) => Number(e.target.value) !== p.low_stock_threshold && threshold(p.slug, e.target.value)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bh-card">
              <h2>Voorraad bijboeken of corrigeren</h2>
              <form className="bh-stock-form" onSubmit={submit}>
                <label className="bh-field"><span>Product</span>
                  <select value={form.product} onChange={set('product')}>
                    {producten.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
                  </select>
                </label>
                <label className="bh-field"><span>Soort</span>
                  <select value={form.reden} onChange={set('reden')}>
                    <option value="inkoop">Inkoop (erbij)</option>
                    <option value="correctie">Correctie (+ of −)</option>
                  </select>
                </label>
                <Field label="Aantal" type="number" value={form.aantal} onChange={set('aantal')} required />
                <Field label="Partij / lot (optioneel)" value={form.partij} onChange={set('partij')} />
                <Field label="THT (optioneel)" type="date" value={form.tht} onChange={set('tht')} />
                <Field label="Notitie (optioneel)" value={form.notitie} onChange={set('notitie')} />
                <button className="bh-btn bh-btn-primary" disabled={busy}>Opslaan</button>
              </form>
              {error && <p className="bh-error" role="alert">{error}</p>}
            </section>

            <section className="bh-card">
              <h2>Laatste mutaties</h2>
              <div className="bh-table-wrap">
                <table className="bh-table">
                  <thead><tr><th>Wanneer</th><th>Product</th><th>Soort</th><th className="num">Aantal</th><th>Partij / THT</th><th>Door</th></tr></thead>
                  <tbody>
                    {mutaties.map((m, n) => (
                      <tr key={n}>
                        <td>{tijd(m.created_at)}</td>
                        <td>{producten.find((p) => p.slug === m.product)?.name || m.product}</td>
                        <td>{REDEN[m.reason] || m.reason}{m.number && <> · <a href={`#/beheer/bestelling/${m.number}`}>#{m.number}</a></>}{m.note && <small>{m.note}</small>}</td>
                        <td className={`num ${m.delta < 0 ? 'neg' : 'pos'}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                        <td>{[m.lot, m.best_before && `THT ${datum(m.best_before)}`].filter(Boolean).join(' · ')}</td>
                        <td>{m.created_by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </Loading>
    </>
  )
}

/* ---------- Kortingscodes ---------- */

const SOORT = { percentage: 'Percentage', bedrag: 'Vast bedrag', verzending: 'Gratis verzending' }
const LEEG = { code: '', soort: 'percentage', waarde: '', omschrijving: '', vanaf: '', tot: '', maxGebruik: '', minBedrag: '', eenmaalPerKlant: true, alleenEerste: false }

function waardeTekst(d) {
  if (d.kind === 'percentage') return `${d.value}%`
  if (d.kind === 'bedrag') return eur(d.value)
  return 'Gratis verzending'
}

function geldigTekst(d) {
  if (d.valid_from && d.valid_until) return `${datum(d.valid_from)} – ${datum(d.valid_until)}`
  if (d.valid_until) return `t/m ${datum(d.valid_until)}`
  if (d.valid_from) return `vanaf ${datum(d.valid_from)}`
  return 'altijd'
}

function Kortingscodes() {
  const [state, , setData] = useData('kortingscodes')
  const [form, setForm] = useState(LEEG)
  const [fields, setFields] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError(''); setFields({})
    try {
      setData(await api('kortingscode', { method: 'POST', body: form }))
      setForm(LEEG)
    } catch (err) { setError(err.message); setFields(err.fields || {}) } finally { setBusy(false) }
  }

  const toggle = async (code, actief) => {
    try { setData(await api('kortingscode-actief', { method: 'POST', body: { code, actief } })) }
    catch (err) { setError(err.message) }
  }

  return (
    <>
      <h1 className="bh-h1">Kortingscodes</h1>
      <section className="bh-card">
        <h2>Nieuwe code</h2>
        <form className="bh-stock-form bh-code-form" onSubmit={submit} noValidate>
          <Field label="Code" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} placeholder="WELKOM10" error={fields.code} required />
          <label className="bh-field"><span>Soort</span>
            <select value={form.soort} onChange={set('soort')}>
              {Object.entries(SOORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {form.soort !== 'verzending' && (
            <Field label={form.soort === 'percentage' ? 'Korting (%)' : 'Korting (€)'} inputMode="decimal" value={form.waarde} onChange={set('waarde')} error={fields.waarde} required />
          )}
          <Field label="Minimum bestelbedrag (€)" inputMode="decimal" value={form.minBedrag} onChange={set('minBedrag')} placeholder="geen" error={fields.minBedrag} />
          <Field label="Geldig vanaf" type="date" value={form.vanaf} onChange={set('vanaf')} />
          <Field label="Geldig t/m" type="date" value={form.tot} onChange={set('tot')} error={fields.tot} />
          <Field label="Max. keer te gebruiken" type="number" min="1" value={form.maxGebruik} onChange={set('maxGebruik')} placeholder="onbeperkt" error={fields.maxGebruik} />
          <Field label="Omschrijving (intern)" value={form.omschrijving} onChange={set('omschrijving')} placeholder="bv. Instagram-actie mei" />
          <label className="bh-check"><input type="checkbox" checked={form.eenmaalPerKlant} onChange={set('eenmaalPerKlant')} /> Eenmaal per klant</label>
          <label className="bh-check"><input type="checkbox" checked={form.alleenEerste} onChange={set('alleenEerste')} /> Alleen eerste bestelling</label>
          <button className="bh-btn bh-btn-primary" disabled={busy}>Code aanmaken</button>
        </form>
        {error && <p className="bh-error" role="alert">{error}</p>}
      </section>

      <Loading state={state}>
        {(codes) => (
          <section className="bh-card">
            <h2>Alle codes</h2>
            {codes.length ? (
              <div className="bh-table-wrap">
                <table className="bh-table">
                  <thead><tr><th>Code</th><th>Korting</th><th>Voorwaarden</th><th>Geldig</th><th className="num">Gebruikt</th><th className="num">Omzet</th><th className="num">Gegeven korting</th><th /></tr></thead>
                  <tbody>
                    {codes.map((d) => (
                      <tr key={d.code} className={d.active ? '' : 'is-off'}>
                        <td><strong className="bh-code">{d.code}</strong>{d.description && <small>{d.description}</small>}</td>
                        <td>{waardeTekst(d)}</td>
                        <td>{[
                          d.min_order_cents ? `vanaf ${eur(d.min_order_cents)}` : null,
                          d.once_per_customer ? 'eenmaal per klant' : null,
                          d.first_order_only ? 'alleen eerste bestelling' : null,
                        ].filter(Boolean).join(' · ') || '—'}</td>
                        <td>{geldigTekst(d)}</td>
                        <td className="num">{d.gebruikt}{d.max_uses ? ` / ${d.max_uses}` : ''}</td>
                        <td className="num">{eur(d.omzet)}</td>
                        <td className="num">{eur(d.korting)}</td>
                        <td className="num">
                          <button type="button" className="bh-btn" onClick={() => toggle(d.code, !d.active)}>{d.active ? 'Uitzetten' : 'Aanzetten'}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="bh-muted">Nog geen kortingscodes.</p>}
            <p className="bh-muted">Gebruikt telt alle bestellingen met de code behalve geannuleerde. Omzet en gegeven korting tellen alleen betaalde bestellingen.</p>
          </section>
        )}
      </Loading>
    </>
  )
}

/* ---------- Abonnementen ---------- */

const ABO_STATUS = {
  nieuw: { label: 'Wacht op 1e betaling', cls: 'st-open' },
  actief: { label: 'Actief', cls: 'st-verzonden' },
  gepauzeerd: { label: 'Gepauzeerd', cls: 'st-betaald' },
  opgezegd: { label: 'Opgezegd', cls: 'st-geannuleerd' },
  mislukt: { label: 'Niet gestart', cls: 'st-terug' },
}
const FREQ = { week: 'Elke week', maand: 'Elke maand' }

function AboStatus({ s }) {
  const st = ABO_STATUS[s] || { label: s, cls: '' }
  return <span className={`bh-status ${st.cls}`}>{st.label}</span>
}

function Abonnementen() {
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [zoek, setZoek] = useState('')
  const [state, reload] = useData('abonnementen', { status, q: zoek })
  const [run, setRun] = useState({ busy: false, msg: '', error: '' })
  useEffect(() => { const t = setTimeout(() => setZoek(q), 300); return () => clearTimeout(t) }, [q])

  const leveringen = async () => {
    setRun({ busy: true, msg: '', error: '' })
    try {
      const r = await api('leveringen', { method: 'POST' })
      const msg = r.aangemaakt.length
        ? `${r.aangemaakt.length} ${r.aangemaakt.length === 1 ? 'levering' : 'leveringen'} aangemaakt: ${r.aangemaakt.map((n) => '#' + n).join(', ')}`
        : 'Er zijn vandaag geen leveringen aan de beurt.'
      setRun({ busy: false, msg: msg + (r.mislukt.length ? ` · ${r.mislukt.length} niet gelukt (${r.mislukt[0].error})` : ''), error: '' })
      reload()
    } catch (e) { setRun({ busy: false, msg: '', error: e.message }) }
  }

  return (
    <>
      <div className="bh-detail-head">
        <h1 className="bh-h1">Abonnementen</h1>
        <div className="bh-actions">
          <button type="button" className="bh-btn bh-btn-primary" disabled={run.busy} onClick={leveringen}>Leveringen van vandaag aanmaken</button>
        </div>
      </div>
      {run.msg && <p className="bh-ok" role="status">{run.msg}</p>}
      {run.error && <p className="bh-error" role="alert">{run.error}</p>}
      <p className="bh-muted">Straks gebeurt dit elke ochtend automatisch, met echte incasso. In de testomgeving maak je de leveringen met deze knop aan; ze worden direct als betaald geboekt.</p>
      <div className="bh-filters">
        <div className="bh-tabs" role="tablist">
          {[['', 'Alle'], ['actief', 'Actief'], ['gepauzeerd', 'Gepauzeerd'], ['opgezegd', 'Opgezegd'], ['nieuw', 'Wacht op betaling'], ['mislukt', 'Niet gestart']].map(([v, l]) => (
            <button key={v} type="button" role="tab" aria-selected={status === v} className={status === v ? 'is-on' : ''} onClick={() => setStatus(v)}>{l}</button>
          ))}
        </div>
        <input className="bh-search" type="search" placeholder="Zoek op naam of e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <section className="bh-card">
        <Loading state={state}>
          {(rows) => rows.length ? (
            <div className="bh-table-wrap">
              <table className="bh-table">
                <thead><tr><th>Klant</th><th>Frequentie</th><th>Volgende levering</th><th className="num">Leveringen</th><th className="num">Prijs</th><th>Sinds</th><th>Status</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td><a href={`#/beheer/abonnement/${r.id}`}>{r.klant}</a><small>{r.email}</small></td>
                      <td>{FREQ[r.frequency]}</td>
                      <td>{r.status === 'actief' ? datum(r.next_delivery) : '–'}</td>
                      <td className="num">{r.leveringen}</td>
                      <td className="num">{eur(r.price_cents * r.quantity)}</td>
                      <td>{datum(r.created_at)}</td>
                      <td><AboStatus s={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="bh-muted">Nog geen abonnementen.</p>}
        </Loading>
      </section>
    </>
  )
}

function Abonnement({ id, me }) {
  const [state, , setData] = useData('abonnement', { id })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [adres, setAdres] = useState(null)
  const [fields, setFields] = useState({})
  const setA = (k) => (e) => setAdres((x) => ({ ...x, [k]: e.target.value }))

  const post = async (actie, extra = {}) => {
    if (actie === 'opzeggen' && !window.confirm('Abonnement opzeggen? Er worden daarna geen leveringen meer aangemaakt.')) return
    setBusy(true); setError(''); setMsg(''); setFields({})
    try {
      const d = await api('abonnement', { method: 'POST', body: { id, actie, ...extra } })
      setData(d)
      if (actie === 'verlengen') setMsg(`Levering #${d.orders[0]?.number} aangemaakt`)
      if (actie === 'adres') { setAdres(null); setMsg('Bezorgadres gewijzigd, geldt vanaf de volgende levering') }
    } catch (e) { setError(e.message); setFields(e.fields || {}) } finally { setBusy(false) }
  }

  return (
    <>
      <a href="#/beheer/abonnementen" className="bh-back">← Abonnementen</a>
      <Loading state={state}>
        {(a) => {
          const link = `${window.location.origin}/#/shop/mijn-abonnement?t=${a.manage_token}`
          const live = a.status === 'actief' || a.status === 'gepauzeerd'
          return (
            <>
              <div className="bh-detail-head">
                <div>
                  <h1 className="bh-h1">Abonnement {a.first_name} {a.last_name} <AboStatus s={a.status} /></h1>
                  <p className="bh-muted">{FREQ[a.frequency]} · {a.quantity} × {a.product_name} · {eur(a.price_cents * a.quantity)} per levering</p>
                </div>
                <div className="bh-actions">
                  {a.status === 'actief' && <button type="button" className="bh-btn bh-btn-primary" disabled={busy} onClick={() => post('verlengen')}>Nu levering aanmaken (test)</button>}
                  {a.status === 'actief' && <button type="button" className="bh-btn" disabled={busy} onClick={() => post('overslaan')}>Volgende overslaan</button>}
                  {a.status === 'actief' && <button type="button" className="bh-btn" disabled={busy} onClick={() => post('pauzeren')}>Pauzeren</button>}
                  {a.status === 'gepauzeerd' && <button type="button" className="bh-btn bh-btn-primary" disabled={busy} onClick={() => post('hervatten')}>Hervatten</button>}
                  {live && <button type="button" className="bh-btn bh-btn-danger" disabled={busy} onClick={() => post('opzeggen')}>Opzeggen</button>}
                </div>
              </div>
              {msg && <p className="bh-ok" role="status">{msg}</p>}
              {error && <p className="bh-error" role="alert">{error}</p>}

              <div className="bh-two bh-two-detail">
                <div className="bh-col">
                  <section className="bh-card">
                    <h2>Leveringen</h2>
                    {a.orders.length ? (
                      <div className="bh-table-wrap">
                        <table className="bh-table">
                          <thead><tr><th>Nr.</th><th>Datum</th><th>Status</th><th className="num">Totaal</th></tr></thead>
                          <tbody>
                            {a.orders.map((o) => (
                              <tr key={o.number}>
                                <td><a href={`#/beheer/bestelling/${o.number}`}>#{o.number}</a>{o.discount_code && <small>code {o.discount_code}</small>}</td>
                                <td>{datum(o.created_at)}</td>
                                <td><Status s={o.status} /></td>
                                <td className="num">{eur(o.total_cents)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p className="bh-muted">Nog geen leveringen.</p>}
                  </section>
                  <section className="bh-card">
                    <h2>Tijdlijn</h2>
                    <ol className="bh-timeline">
                      {a.events.map((ev, n) => (
                        <li key={n}>
                          <span>{ev.message}{ev.created_by && <small> · {ev.created_by === me.name ? 'jij' : ev.created_by}</small>}</span>
                          <time>{tijd(ev.created_at)}</time>
                        </li>
                      ))}
                    </ol>
                  </section>
                </div>
                <div className="bh-col">
                  <section className="bh-card">
                    <h2>Planning</h2>
                    <p><strong>Volgende levering:</strong> {a.status === 'actief' ? datum(a.next_delivery) : '–'}</p>
                    {live && (
                      <label className="bh-field"><span>Frequentie</span>
                        <select value={a.frequency} disabled={busy} onChange={(e) => post('frequentie', { frequentie: e.target.value })}>
                          <option value="week">Elke week</option>
                          <option value="maand">Elke maand</option>
                        </select>
                      </label>
                    )}
                    <p className="bh-muted">Gestart {a.started_at ? datum(a.started_at) : '–'}{a.canceled_at ? ` · opgezegd ${datum(a.canceled_at)}` : ''}</p>
                    {a.cancel_reason && <p className="bh-muted">Reden: {a.cancel_reason}</p>}
                  </section>
                  <section className="bh-card">
                    <h2>Klant</h2>
                    <p><strong>{a.first_name} {a.last_name}</strong></p>
                    <p><a href={`mailto:${a.email}`}>{a.email}</a></p>
                    {a.phone && <p>{a.phone}</p>}
                    <a href={`#/beheer/klant/${a.customer_id}`}>Klantkaart openen →</a>
                  </section>
                  <section className="bh-card">
                    <h2>Bezorging</h2>
                    {!adres ? (
                      <>
                        <p>{a.ship_name}<br />{a.ship_street} {a.ship_house_number}{a.ship_house_addition ? ` ${a.ship_house_addition}` : ''}<br />{postcode(a.ship_postcode)} {a.ship_city}</p>
                        {live && (
                          <button type="button" className="bh-btn" onClick={() => setAdres({ postcode: a.ship_postcode || '', houseNumber: a.ship_house_number || '', addition: a.ship_house_addition || '', street: a.ship_street || '', city: a.ship_city || '' })}>
                            Adres wijzigen
                          </button>
                        )}
                      </>
                    ) : (
                      <form className="bh-address-form" onSubmit={(e) => { e.preventDefault(); post('adres', { adres }) }} noValidate>
                        <Field label="Postcode" value={adres.postcode} onChange={setA('postcode')} error={fields.postcode} />
                        <Field label="Huisnummer" value={adres.houseNumber} onChange={setA('houseNumber')} error={fields.houseNumber} />
                        <Field label="Toevoeging" value={adres.addition} onChange={setA('addition')} />
                        <Field label="Straat" value={adres.street} onChange={setA('street')} error={fields.street} />
                        <Field label="Plaats" value={adres.city} onChange={setA('city')} error={fields.city} />
                        <p className="bh-muted">Geldt vanaf de volgende levering. Al aangemaakte leveringen houden het oude adres.</p>
                        <div className="bh-actions">
                          <button className="bh-btn bh-btn-primary" disabled={busy}>Opslaan</button>
                          <button type="button" className="bh-btn" disabled={busy} onClick={() => { setAdres(null); setFields({}) }}>Annuleren</button>
                        </div>
                      </form>
                    )}
                  </section>
                  <section className="bh-card">
                    <h2>Betaling</h2>
                    <p>Nagebootst · {a.mandate_ref ? 'machtiging actief' : 'nog geen machtiging'}</p>
                    <p className="bh-muted">Link voor de klant (komt straks in de mail):</p>
                    <button type="button" className="bh-btn" onClick={() => { navigator.clipboard?.writeText(link); setMsg('Link gekopieerd') }}>Kopieer "Mijn abonnement"-link</button>
                  </section>
                </div>
              </div>
            </>
          )
        }}
      </Loading>
    </>
  )
}

/* ---------- Root ---------- */

export default function Beheer({ hash }) {
  const [path, qs] = hash.replace(/^#\/beheer\/?/, '').split('?')
  const query = new URLSearchParams(qs || '')
  const [auth, setAuth] = useState({ loading: true, me: null, canStart: false, hasAccounts: true })
  const [mode, setMode] = useState(path === 'start' ? 'start' : 'login')

  useEffect(() => {
    document.title = 'Beheer | ÉLAN'
    let meta = document.querySelector('meta[name="robots"]')
    if (!meta) { meta = document.createElement('meta'); meta.name = 'robots'; document.head.appendChild(meta) }
    meta.content = 'noindex, nofollow'
    api('me')
      .then((d) => {
        setAuth({ loading: false, me: d.me, canStart: d.aanmeldenMogelijk, hasAccounts: d.heeftAccounts })
        if (!d.me && !d.heeftAccounts && d.aanmeldenMogelijk) setMode('start')
      })
      .catch(() => setAuth({ loading: false, me: null, canStart: false, hasAccounts: true }))
  }, [])

  useEffect(() => { window.scrollTo(0, 0) }, [hash])

  if (auth.loading) return <div className="bh-auth"><p className="bh-muted">Laden…</p></div>
  if (!auth.me) {
    return (
      <AuthScreen
        mode={mode}
        setMode={setMode}
        canStart={auth.canStart}
        onDone={(me) => { setAuth((a) => ({ ...a, me })); if (path === 'start') window.location.hash = '#/beheer' }}
      />
    )
  }

  const logout = async () => {
    await api('logout', { method: 'POST' }).catch(() => {})
    setAuth((a) => ({ ...a, me: null }))
    setMode('login')
  }

  const [section, id] = path.split('/')
  let page
  if (section === 'bestellingen') page = <Bestellingen key={hash} query={query} />
  else if (section === 'bestelling' && id) page = <Bestelling key={id} nummer={id} me={auth.me} />
  else if (section === 'klanten') page = <Klanten />
  else if (section === 'klant' && id) page = <Klant key={id} id={id} />
  else if (section === 'voorraad') page = <Voorraad />
  else if (section === 'kortingscodes') page = <Kortingscodes />
  else if (section === 'abonnementen') page = <Abonnementen />
  else if (section === 'abonnement' && id) page = <Abonnement key={id} id={id} me={auth.me} />
  else page = <Overzicht />

  return <Layout route={path} me={auth.me} onLogout={logout}>{page}</Layout>
}
