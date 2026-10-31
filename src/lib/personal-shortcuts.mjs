/**
 * 已弃用：个人服务地址不再硬编码进所有用户共用的前端资源。
 * 请使用工作台中的“导入私人书签”功能导入独立的 JSON 文件。
 */
export const PERSONAL_SHORTCUTS = Object.freeze([])

export function normalizeShortcutUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value.trim())
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return ''
    const hostname = url.hostname.toLowerCase().replace(/^www\./, '')
    const port = url.port ? `:${url.port}` : ''
    const pathname = url.pathname.replace(/\/+$/, '')
    return `${hostname}${port}${pathname}`
  } catch {
    return ''
  }
}

export function getMissingPersonalShortcuts(existingBookmarks = [], presets = PERSONAL_SHORTCUTS) {
  const existing = new Set(existingBookmarks.map((item) => normalizeShortcutUrl(item?.url)).filter(Boolean))
  return presets.filter((item) => !existing.has(normalizeShortcutUrl(item.url))).map((item) => ({ ...item }))
}

export function buildPersonalShortcutRows(existingBookmarks, selectedIds, presets = PERSONAL_SHORTCUTS) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds.filter((id) => typeof id === 'string') : [])
  const selectedItems = getMissingPersonalShortcuts(existingBookmarks, presets).filter((item) => selected.has(item.id))
  const maxSortOrder = existingBookmarks.reduce((max, item) => {
    const value = Number(item?.sort_order)
    return Number.isFinite(value) ? Math.max(max, value) : max
  }, -1)
  return selectedItems.map((item, index) => ({ title: item.title, url: item.url, icon: item.icon, category: item.category, is_public: false, sort_order: maxSortOrder + index + 1 }))
}
