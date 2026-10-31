import { computed, ref } from 'vue'
import type { User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const user = ref<User | null>(null)
const ready = ref(false)
let initializationPromise: Promise<void> | null = null
let authSubscription: { unsubscribe: () => void } | null = null

export function useAuth() {
  const isLoggedIn = computed(() => Boolean(user.value))

  function initialize(): Promise<void> {
    if (initializationPromise) return initializationPromise

    initializationPromise = (async () => {
      if (!isSupabaseConfigured) {
        ready.value = true
        return
      }

      // Subscribe before reading the session so an auth event is not missed during startup.
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        user.value = session?.user ?? null
        ready.value = true
      })
      authSubscription = data.subscription

      try {
        const { data: sessionData, error } = await supabase.auth.getSession()
        if (error) {
          console.error('Could not restore Supabase session:', error.message)
          user.value = null
        } else {
          user.value = sessionData.session?.user ?? null
        }
      } catch (error) {
        console.error('Could not restore Supabase session:', error)
        user.value = null
      } finally {
        ready.value = true
      }
    })()

    return initializationPromise
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    user.value = null
  }

  function dispose() {
    authSubscription?.unsubscribe()
    authSubscription = null
    initializationPromise = null
    ready.value = false
    user.value = null
  }

  return { user, ready, isLoggedIn, initialize, signOut, dispose }
}
