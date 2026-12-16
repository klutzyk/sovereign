import { useState } from 'react'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import App from './App'
import { MultiplayerApp } from './multiplayer/MultiplayerApp'
import { multiplayerConfigured } from './multiplayer/supabase'

export default function SovereignRoot() {
  const [mode, setMode] = useState<'multiplayer' | 'demo'>(() => window.location.search.includes('mode=demo') ? 'demo' : 'multiplayer')

  if (mode === 'demo') {
    return <><button className="mode-switch" onClick={() => setMode('multiplayer')}><ShieldCheck size={15} /> Enter persistent world</button><App /></>
  }
  if (!multiplayerConfigured) {
    return <main className="connection-gate"><div className="gate-card"><div className="crest"><ShieldAlert size={18} /></div><p className="eyebrow">MULTIPLAYER CONNECTION REQUIRED</p><h1>The founding nation awaits its connection.</h1><p>Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.local</code>, then restart Vite. Sovereign will never substitute demo balances for a failed multiplayer connection.</p><button className="button button-ghost" onClick={() => setMode('demo')}>Open isolated local demo</button></div></main>
  }
  return <MultiplayerApp onOpenDemo={() => setMode('demo')} />
}
