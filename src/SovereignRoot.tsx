import { lazy, Suspense, useState } from 'react'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { PreviewApp } from './PreviewApp'
import { multiplayerConfigured } from './multiplayer/supabase'
import { isPublicRoutePath } from './multiplayer/societySharing'
import { characterPreferences, type CharacterPreferences } from './domain/preview'

const Sandbox = lazy(() => import('./App'))
const Multiplayer = lazy(async () => ({ default: (await import('./multiplayer/MultiplayerApp')).MultiplayerApp }))
const PublicIdentity = lazy(async () => ({ default: (await import('./multiplayer/SocietyDiscovery')).PublicIdentity }))

export default function SovereignRoot() {
  const [mode, setMode] = useState<'preview' | 'multiplayer' | 'sandbox'>(() => {
    const requested = new URLSearchParams(window.location.search).get('mode')
    if (requested === 'sandbox') return 'sandbox'
    if (requested === 'multiplayer') return 'multiplayer'
    return requested === 'preview' || !multiplayerConfigured ? 'preview' : 'multiplayer'
  })
  const [authIntent, setAuthIntent] = useState<'register' | 'signin'>('signin')
  const [previewPreferences, setPreviewPreferences] = useState<CharacterPreferences | undefined>()

  if (isPublicRoutePath(window.location.pathname)) {
    return <Suspense fallback={<main className="connection-gate">Opening the public register…</main>}><PublicIdentity /></Suspense>
  }

  if (mode === 'sandbox') {
    return <><button className="mode-switch" onClick={() => setMode('preview')}><ShieldCheck size={15} /> Return to player preview</button><Suspense fallback={<main className="connection-gate">Opening sandbox...</main>}><Sandbox /></Suspense></>
  }
  if (mode === 'preview') {
    return <PreviewApp
      onStartPersistent={(preview) => { setPreviewPreferences(preview && characterPreferences(preview)); setAuthIntent('register'); setMode('multiplayer') }}
      onReturning={() => { setAuthIntent('signin'); setMode('multiplayer') }}
      onOpenSandbox={() => setMode('sandbox')}
    />
  }
  if (!multiplayerConfigured) {
    return <main className="connection-gate"><div className="gate-card"><div className="crest"><ShieldAlert size={18} /></div><p className="eyebrow">PERSISTENT WORLD UNAVAILABLE</p><h1>The shared nation cannot be reached.</h1><p>The playable preview remains available, but its money and possessions never substitute for a persistent character.</p><button className="button button-ghost" onClick={() => setMode('preview')}>Return to playable preview</button></div></main>
  }
  return <Suspense fallback={<main className="connection-gate">Opening the shared world...</main>}><Multiplayer initialAuthMode={authIntent} previewPreferences={previewPreferences} onOpenDemo={() => setMode('preview')} /></Suspense>
}
