import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { LangProvider } from './lang.jsx'
import './styles.css'

/* Alleen in de testomgeving van de webshop (VITE_SHOP_ENABLED=true op de
   preview van de branch `webshop`). Op www.drinkelan.com staat hij nooit. */
const SHOP_TEST = import.meta.env.VITE_SHOP_ENABLED === 'true'

function TestBadge() {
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
