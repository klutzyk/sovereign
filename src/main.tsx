import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import SovereignRoot from './SovereignRoot'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/outfit'
import './multiplayer/multiplayer.css'
import './styles.css'
import './preview.css'
import './home/navigation.css'

const Gallery = import.meta.env.DEV && window.location.pathname === '/__art' ? lazy(() => import('./art/AssetGallery')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>{Gallery ? <Suspense fallback={<p>Loading asset gallery?</p>}><Gallery /></Suspense> : <SovereignRoot />}</StrictMode>,
)
