import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const isSupabaseConfigured = Boolean(url && key)

// A valid placeholder keeps the UI renderable while setup is incomplete.
// Requests are disabled by the app until isSupabaseConfigured is true.
export const supabase: SupabaseClient<Database> = createClient<Database>(
  url || 'https://placeholder.supabase.co',
  key || 'placeholder-publishable-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  },
)
