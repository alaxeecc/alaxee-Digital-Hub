/**
 * Alaxee 的个人入口建议清单。
 * 只在用户主动确认后导入；所有入口默认为私人，不会自动给其他账号添加。
 */
export const PERSONAL_SHORTCUTS = Object.freeze([
  { id: 'pan', title: 'Pan', url: 'https://pan.alaxee.cc/', icon: '📁', category: '我的服务', is_public: false },
  { id: 'status', title: 'Status', url: 'https://status.alaxee.cc/', icon: '📡', category: '我的服务', is_public: false },
  { id: 'img', title: 'Img', url: 'https://img.alaxee.cc/', icon: '🖼️', category: '我的服务', is_public: false },
  { id: 'node', title: 'Node', url: 'https://node.alaxee.cc/', icon: '🧩', category: '我的服务', is_public: false },
  { id: 'usage', title: 'Usage', url: 'https://usage.alaxee.cc/', icon: '📊', category: '我的服务', is_public: false },
  { id: 'github', title: 'GitHub', url: 'https://github.com/alaxee99', icon: '🐙', category: '开发', is_public: false },
])

export function normalizeShortcutUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value.trim())
    if (!['http:', 'https:'].includes(url.protocol)) return ''
    url.hash = ''
    url.search = ''
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '')
    url.pathname = url.pathname.replace(/\/+$/, '') || '/'
    const port = url.port ? `:${url.port}` : ''
    return `${url.hostname}${port}${url.pathname}`.replace(/\/$/, '') || `${url.hostname}${port}`
  } catch {
    return ''
  }
}

export function getMissingPersonalShortcuts(existingBookmarks = [], presets = PERSONAL_SHORTCUTS) {
  const existing = new Set(existingBookmarks.map((item) => normalizeShortcutUrl(item?.url)).filter(Boolean))
  return presets
    .filter((item) => !existing.has(normalizeShortcutUrl(item.url)))
    .map((item) => ({ ...item }))
}

export function buildPersonalShortcutRows(existingBookmarks, selectedIds, presets = PERSONAL_SHORTCUTS) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds.filter((id) => typeof id === 'string') : [])
  const missing = getMissingPersonalShortcuts(existingBookmarks, presets)
  const selectedItems = missing.filter((item) => selected.has(item.id))
  const maxSortOrder = existingBookmarks.reduce((max, item) => {
    const value = Number(item?.sort_order)
    return Number.isFinite(value) ? Math.max(max, value) : max
  }, -1)

  return selectedItems.map((item, index) => ({
    title: item.title,
    url: item.url,
    icon: item.icon,
    category: item.category,
    is_public: false,
    sort_order: maxSortOrder + index + 1,
  }))
}
