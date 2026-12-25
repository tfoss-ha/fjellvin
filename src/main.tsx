import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { removePredefinedLocations } from './db/database'
import { startAutoSync } from './lib/sync/autosync'
import App from './App.tsx'
import './index.css'

void removePredefinedLocations()
void startAutoSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)