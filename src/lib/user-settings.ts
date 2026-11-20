import { createUserSettingsLoader } from './user-settings-cache.mjs'
import { createUserSettingsRowWriter, type UserSettingsWriteFields, type UserSettingsWriteOptions } from './user-settings-layout-write'
import { supabase } from './supabase'

const userSettingsLoader = createUserSettingsLoader((userId: string) =>
  supabase.from('user_settings')
    .select('theme,accent,search_provider,weather_city,layout')
    .eq('user_id', userId)
    .maybeSingle(),
)

const userSettingsWriter = createUserSettingsRowWriter({
  async read(userId) {
    const { data, error } = await supabase.from('user_settings')
      .select('layout,updated_at')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw error
    return data
  },
  async compareAndSet({ userId, expectedUpdatedAt, nextUpdatedAt, layout, fields }) {
    const { data, error } = await supabase.from('user_settings')
      .update({ ...fields, layout, updated_at: nextUpdatedAt })
      .eq('user_id', userId)
      .eq('updated_at', expectedUpdatedAt)
      .select('user_id')
      .maybeSingle()
    if (error) throw error
    return Boolean(data?.user_id)
  },
})

export function loadUserSettings(userId: string) {
  return userSettingsLoader.load(userId)
}

export function invalidateUserSettings(userId?: string) {
  userSettingsLoader.invalidate(userId)
}

export async function updateUserSettings(
  userId: string,
  transformLayout: (currentLayout: import('./database.types').Json) => import('./database.types').Json,
  fields: UserSettingsWriteFields = {},
  options: UserSettingsWriteOptions = {},
) {
  const result = await userSettingsWriter(userId, transformLayout, fields, options)
  invalidateUserSettings(userId)
  return result
}
