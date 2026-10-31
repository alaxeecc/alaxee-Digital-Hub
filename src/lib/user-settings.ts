import { createUserSettingsLoader } from './user-settings-cache.mjs'
import { supabase } from './supabase'

const userSettingsLoader = createUserSettingsLoader((userId: string) =>
  supabase.from('user_settings')
    .select('theme,accent,search_provider,weather_city,layout')
    .eq('user_id', userId)
    .maybeSingle(),
)

export function loadUserSettings(userId: string) {
  return userSettingsLoader.load(userId)
}

export function invalidateUserSettings(userId?: string) {
  userSettingsLoader.invalidate(userId)
}
