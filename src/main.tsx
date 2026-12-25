import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ensureDefaultLocations } from './db/database'
import App from './App.tsx'
import './index.css'

void ensureDefaultLocations()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)