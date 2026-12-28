import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const multiplayerConfigured = Boolean(supabaseUrl && publishableKey)
export const multiplayerFixture = import.meta.env.DEV && publishableKey === "local-browser-fixture"
export const xAuthEnabled = import.meta.env.VITE_X_AUTH_ENABLED === 'true' && !multiplayerFixture
export const xLinkEnabled = xAuthEnabled && import.meta.env.VITE_X_LINK_ENABLED === 'true'
export const xProvider = 'custom:sovereign-x'

// OAuth provider credentials are not needed to play. Keep only the Sovereign
// session in persistent storage. PKCE verifier values pass through unchanged.
const authStorage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  removeItem: (key: string) => window.localStorage.removeItem(key),
  setItem(key: string, value: string) {
    if (value.startsWith('{')) {
      const stored = JSON.parse(value)
      delete stored.provider_token
      delete stored.provider_refresh_token
      value = JSON.stringify(stored)
    }
    window.localStorage.setItem(key, value)
  },
}

export const supabase: SupabaseClient | null = multiplayerConfigured
  ? createClient(supabaseUrl!, publishableKey!, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: authStorage },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error('Multiplayer is not configured. Add the two VITE_SUPABASE_* variables.')
  return supabase
}

export function xAuthRedirect(linking: boolean): string {
  return new URL(linking ? '/?mode=multiplayer&x=link' : '/?mode=multiplayer&x=signin', window.location.origin).href
}
