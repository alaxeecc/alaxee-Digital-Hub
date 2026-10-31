import { computed, ref } from 'vue'
import type { User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const user = ref<User | null>(null)
const ready = ref(false)
let initialized = false

export function useAuth() {
  const isLoggedIn = computed(() => Boolean(user.value))

  async function initialize() {
    if (initialized || !isSupabaseConfigured) {
      ready.value = true
      return
    }
    initialized = true
    const { data } = await supabase.auth.getSession()
    user.value = data.session?.user ?? null
    ready.value = true
    supabase.auth.onAuthStateChange((_event, session) => {
      user.value = session?.user ?? null
    })
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    user.value = null
  }

  return { user, ready, isLoggedIn, initialize, signOut }
}
