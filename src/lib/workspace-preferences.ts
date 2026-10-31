import type { Json } from './database.types'

export type RecentBookmark = {
  id: string
  visitedAt: string
}

export type WorkspacePreferences = {
  version: 1
  favoriteBookmarkIds: string[]
  recentBookmarks: RecentBookmark[]
}

export const RECENT_BOOKMARK_LIMIT = 8
export const WORKSPACE_PREFERENCES_GUEST_KEY = 'alaxee-workspace-preferences:guest'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function createWorkspacePreferences(): WorkspacePreferences {
  return { version: 1, favoriteBookmarkIds: [], recentBookmarks: [] }
}

export function normalizeWorkspacePreferences(input: unknown): WorkspacePreferences {
  if (!isRecord(input)) return createWorkspacePreferences()

  const favoriteBookmarkIds = Array.isArray(input.favoriteBookmarkIds)
    ? [...new Set(input.favoriteBookmarkIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim()))].slice(0, 200)
    : []

  const recentBookmarks: RecentBookmark[] = []
  const seen = new Set<string>()
  if (Array.isArray(input.recentBookmarks)) {
    for (const candidate of input.recentBookmarks) {
      if (!isRecord(candidate) || typeof candidate.id !== 'string' || !candidate.id.trim()) continue
      const id = candidate.id.trim()
      if (seen.has(id)) continue
      const visitedAt = typeof candidate.visitedAt === 'string' && !Number.isNaN(Date.parse(candidate.visitedAt))
        ? new Date(candidate.visitedAt).toISOString()
        : new Date(0).toISOString()
      recentBookmarks.push({ id, visitedAt })
      seen.add(id)
    }
  }

  recentBookmarks.sort((a, b) => Date.parse(b.visitedAt) - Date.parse(a.visitedAt))
  return { version: 1, favoriteBookmarkIds, recentBookmarks: recentBookmarks.slice(0, RECENT_BOOKMARK_LIMIT) }
}

/** Preferences live alongside layout profiles in user_settings.layout, so no schema migration is needed. */
export function readWorkspacePreferences(layoutValue: unknown): WorkspacePreferences {
  if (!isRecord(layoutValue)) return createWorkspacePreferences()
  return normalizeWorkspacePreferences(layoutValue.workspace)
}

/** Keep the existing layout profile fields intact while updating workspace-only metadata. */
export function writeWorkspacePreferences(layoutValue: unknown, preferences: WorkspacePreferences): Json {
  const base = isRecord(layoutValue) ? { ...layoutValue } : {}
  base.workspace = normalizeWorkspacePreferences(preferences)
  return base as Json
}

export function toggleFavoriteBookmark(preferences: WorkspacePreferences, bookmarkId: string): WorkspacePreferences {
  const id = bookmarkId.trim()
  if (!id) return normalizeWorkspacePreferences(preferences)
  const current = normalizeWorkspacePreferences(preferences)
  const selected = new Set(current.favoriteBookmarkIds)
  if (selected.has(id)) selected.delete(id)
  else selected.add(id)
  return { ...current, favoriteBookmarkIds: [...selected] }
}

export function recordRecentBookmark(
  preferences: WorkspacePreferences,
  bookmarkId: string,
  visitedAt: string | Date = new Date(),
): WorkspacePreferences {
  const id = bookmarkId.trim()
  if (!id) return normalizeWorkspacePreferences(preferences)
  const current = normalizeWorkspacePreferences(preferences)
  const parsedDate = visitedAt instanceof Date ? visitedAt : new Date(visitedAt)
  const timestamp = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString()
  return normalizeWorkspacePreferences({
    ...current,
    recentBookmarks: [
      { id, visitedAt: timestamp },
      ...current.recentBookmarks.filter((item) => item.id !== id),
    ],
  })
}

export function pruneWorkspacePreferences(
  preferences: WorkspacePreferences,
  validBookmarkIds: Iterable<string>,
): WorkspacePreferences {
  const valid = new Set(validBookmarkIds)
  const current = normalizeWorkspacePreferences(preferences)
  return {
    ...current,
    favoriteBookmarkIds: current.favoriteBookmarkIds.filter((id) => valid.has(id)),
    recentBookmarks: current.recentBookmarks.filter((item) => valid.has(item.id)),
  }
}

export function rankBookmarks<T extends { id: string }>(bookmarks: T[], preferences: WorkspacePreferences): T[] {
  const current = normalizeWorkspacePreferences(preferences)
  const favorites = new Set(current.favoriteBookmarkIds)
  const recentRank = new Map(current.recentBookmarks.map((item, index) => [item.id, index]))
  return [...bookmarks].sort((a, b) => {
    const favoriteDifference = Number(favorites.has(b.id)) - Number(favorites.has(a.id))
    if (favoriteDifference) return favoriteDifference
    const recentA = recentRank.get(a.id)
    const recentB = recentRank.get(b.id)
    if (recentA !== undefined || recentB !== undefined) {
      return (recentA ?? Number.MAX_SAFE_INTEGER) - (recentB ?? Number.MAX_SAFE_INTEGER)
    }
    return 0
  })
}

export type FocusTodo = {
  id: string
  title: string
  is_completed: boolean
  priority: string
  due_at?: string | null
}

export function selectFocusTodos<T extends FocusTodo>(todos: T[], limit = 3, now = new Date()): T[] {
  const priorityRank: Record<string, number> = { high: 0, normal: 1, low: 2 }
  return todos
    .filter((todo) => !todo.is_completed)
    .sort((a, b) => {
      const priorityDifference = (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1)
      if (priorityDifference) return priorityDifference
      const dateA = a.due_at ? Date.parse(a.due_at) : Number.POSITIVE_INFINITY
      const dateB = b.due_at ? Date.parse(b.due_at) : Number.POSITIVE_INFINITY
      const safeA = Number.isNaN(dateA) ? Number.POSITIVE_INFINITY : dateA
      const safeB = Number.isNaN(dateB) ? Number.POSITIVE_INFINITY : dateB
      if (safeA !== safeB) return safeA - safeB
      return a.title.localeCompare(b.title, 'zh-CN')
    })
    .slice(0, Math.max(0, limit))
    .map((todo) => ({ ...todo }))
}

export function formatDueDate(value: string | null | undefined, now = new Date()): string {
  if (!value) return '未设期限'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '日期无效'
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const due = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const dayDifference = Math.round((due - start) / 86_400_000)
  if (dayDifference < 0) return `逾期 ${Math.abs(dayDifference)} 天`
  if (dayDifference === 0) return '今天到期'
  if (dayDifference === 1) return '明天到期'
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }).format(date)
}
