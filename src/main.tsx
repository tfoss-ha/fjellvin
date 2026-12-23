import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { ensureDefaultLocations } from './db/database'
import App from './App.tsx'
import './index.css'

registerSW({ immediate: true })
void ensureDefaultLocations()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)