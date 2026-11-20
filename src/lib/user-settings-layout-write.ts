import type { Database, Json } from './database.types'

export type UserSettingsWriteFields = Pick<
  Database['public']['Tables']['user_settings']['Update'],
  'theme' | 'accent' | 'search_provider' | 'weather_city'
>

export type UserSettingsLayoutSnapshot = {
  layout: Json
  updated_at: string
}

export type UserSettingsCompareAndSetInput = {
  userId: string
  expectedUpdatedAt: string
  nextUpdatedAt: string
  layout: Json
  fields: UserSettingsWriteFields
}

export type UserSettingsLayoutStore = {
  read(userId: string): Promise<UserSettingsLayoutSnapshot | null>
  compareAndSet(input: UserSettingsCompareAndSetInput): Promise<boolean>
}

export type UserSettingsWriteOptions = {
  maxAttempts?: number
}

export type UserSettingsWriteResult = {
  layout: Json
  updatedAt: string
}

/**
 * Apply a namespace-specific transform against the latest JSONB value.
 * Compare-and-set prevents a stale read from replacing a newer row.
 */
export function createUserSettingsRowWriter(
  store: UserSettingsLayoutStore,
  options: { now?: () => number; maxAttempts?: number } = {},
) {
  const now = options.now ?? Date.now
  const requestedAttempts = options.maxAttempts ?? 3
  const defaultMaxAttempts = Number.isFinite(requestedAttempts)
    ? Math.max(1, Math.floor(requestedAttempts))
    : 3

  return async function updateUserSettingsRow(
    userId: string,
    transformLayout: (currentLayout: Json) => Json,
    fields: UserSettingsWriteFields = {},
    writeOptions: UserSettingsWriteOptions = {},
  ): Promise<UserSettingsWriteResult> {
    const requestedWriteAttempts = writeOptions.maxAttempts ?? defaultMaxAttempts
    const maxAttempts = Number.isFinite(requestedWriteAttempts)
      ? Math.max(1, Math.floor(requestedWriteAttempts))
      : defaultMaxAttempts

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const current = await store.read(userId)
      if (!current) throw new Error('无法读取当前账户设置，请重新登录后再试。')

      const previousTimestamp = Date.parse(current.updated_at)
      if (!Number.isFinite(previousTimestamp)) {
        throw new Error('账户设置版本无效，已停止保存以避免覆盖数据。')
      }

      // Ensure a strictly newer revision even when multiple writes happen in one millisecond.
      const nextUpdatedAt = new Date(Math.max(now(), previousTimestamp + 1)).toISOString()
      const nextLayout = transformLayout(current.layout)
      const committed = await store.compareAndSet({
        userId,
        expectedUpdatedAt: current.updated_at,
        nextUpdatedAt,
        layout: nextLayout,
        fields,
      })

      if (committed) return { layout: nextLayout, updatedAt: nextUpdatedAt }
    }

    throw new Error('个人设置在保存期间被其他操作更新，请重试。为保护数据，本次没有覆盖较新的设置。')
  }
}
