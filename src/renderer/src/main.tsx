import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { DrpApi } from '../../shared/types'
import { App } from './App'
import './styles.css'

declare global {
  interface Window {
    drp: DrpApi
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
