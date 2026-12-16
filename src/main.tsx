import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import SovereignRoot from './SovereignRoot'
import './styles.css'
import './multiplayer/multiplayer.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><SovereignRoot /></StrictMode>,
)
