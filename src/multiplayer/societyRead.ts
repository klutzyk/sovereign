import { useEffect, useState } from 'react'
import { requireSupabase } from './supabase'

type ReadResult<T> = { data: T | null; pending: boolean; error: boolean }

export function useSocietyRead<T>(rpc: string, enabled = true, args = '', refresh = ''): ReadResult<T> {
  const key = rpc + args
  const [result, setResult] = useState<(ReadResult<T> & { key: string }) | null>(null)
  useEffect(() => {
    if (!enabled) return
    let current = true
    const client = requireSupabase()
    void client.rpc(rpc, args ? JSON.parse(args) : {}).then(({ data, error }) => {
      if (current) setResult({ key, data: data as T | null, pending: false, error: Boolean(error) })
    })
    return () => { current = false }
  }, [args, enabled, key, refresh, rpc])
  return result?.key === key ? result : { data: null, pending: enabled, error: false }
}
