export interface UserSettingsCacheOptions {
  ttlMs?: number
  now?: () => number
}

export interface UserSettingsLoader<T> {
  load(userId: string): Promise<T>
  invalidate(userId?: string | null): void
}

export function createUserSettingsLoader<T>(
  fetcher: (userId: string) => Promise<T>,
  options?: UserSettingsCacheOptions,
): UserSettingsLoader<T>
