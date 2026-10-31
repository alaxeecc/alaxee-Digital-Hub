export interface UserSettingsCacheOptions {
  ttlMs?: number
  now?: () => number
}

export interface UserSettingsLoader<T> {
  load(userId: string): Promise<Awaited<T>>
  invalidate(userId?: string | null): void
}

/** Accepts native promises and Supabase/PostgREST thenable query builders. */
export function createUserSettingsLoader<T>(
  fetcher: (userId: string) => T | PromiseLike<T>,
  options?: UserSettingsCacheOptions,
): UserSettingsLoader<T>
