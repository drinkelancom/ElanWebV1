import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { LangProvider } from './lang.jsx'
import { SHOP_TEST } from './data.js'
import './styles.css'

/* Alleen in de testomgeving van de webshop (VITE_SHOP_ENABLED=true op de
   preview van de branch `webshop`). Op www.drinkelan.com staat hij nooit. */

function TestBadge() {
  const [hash, setHash] = React.useState(window.location.hash)
  React.useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  if (hash.startsWith('#/beheer')) return null  // het beheer heeft een eigen testbalk
  return (
    <div role="status" style={{
      position: 'fixed', left: 16, bottom: 16, zIndex: 9999,
      background: '#0c2c1b', color: '#FFFAEE', borderRadius: 999,
      padding: '8px 14px', font: '600 13px/1.2 system-ui, sans-serif',
      boxShadow: '0 4px 14px rgba(0,0,0,.25)', pointerEvents: 'none',
    }}>
      Testomgeving webshop · niets is echt
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LangProvider>
      <App />
      {SHOP_TEST && <TestBadge />}
    </LangProvider>
  </React.StrictMode>,
)
