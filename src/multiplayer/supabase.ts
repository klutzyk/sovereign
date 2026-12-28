import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const multiplayerConfigured = Boolean(supabaseUrl && publishableKey)
export const multiplayerFixture = import.meta.env.DEV && publishableKey === "local-browser-fixture"

export const supabase: SupabaseClient | null = multiplayerConfigured
  ? createClient(supabaseUrl!, publishableKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error('Multiplayer is not configured. Add the two VITE_SUPABASE_* variables.')
  return supabase
}
