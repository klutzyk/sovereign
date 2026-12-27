import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import SovereignRoot from './SovereignRoot'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/outfit'
import './multiplayer/multiplayer.css'
import './styles.css'
import './preview.css'
import './home/navigation.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><SovereignRoot /></StrictMode>,
)
