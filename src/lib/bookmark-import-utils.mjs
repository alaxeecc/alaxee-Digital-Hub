const MAX_BOOKMARKS = 200
const MAX_TITLE_LENGTH = 80
const MAX_CATEGORY_LENGTH = 40
const MAX_ICON_LENGTH = 32
const MAX_URL_LENGTH = 2048

export function normalizeBookmarkImportUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value.trim())
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return ''
    url.hash = ''
    url.hostname = url.hostname.toLowerCase()
    url.pathname = url.pathname.replace(/\/{2,}/g, '/')
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/$/, '')
    return url.toString()
  } catch {
    return ''
  }
}

export function parseBookmarkImportDocument(input) {
  let document = input
  if (typeof input === 'string') {
    try { document = JSON.parse(input) } catch { throw new Error('书签文件不是有效的 JSON。') }
  }
  if (!document || typeof document !== 'object' || Array.isArray(document)) throw new Error('书签文件格式不正确。')
  if (document.format !== 'alaxee-bookmarks' || document.version !== 1 || !Array.isArray(document.bookmarks)) {
    throw new Error('无法识别书签文件版本，请使用 Alaxee 书签文件。')
  }
  if (document.bookmarks.length > MAX_BOOKMARKS) throw new Error(`单个文件最多允许导入 ${MAX_BOOKMARKS} 个入口。`)

  const seen = new Set()
  const bookmarks = []
  for (const [index, item] of document.bookmarks.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`第 ${index + 1} 个入口格式不正确。`)
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const url = typeof item.url === 'string' ? item.url.trim() : ''
    const icon = typeof item.icon === 'string' ? item.icon.trim() : '↗'
    const category = typeof item.category === 'string' ? item.category.trim() : '未分类'
    if (!title || title.length > MAX_TITLE_LENGTH) throw new Error(`第 ${index + 1} 个入口名称为空或超过 ${MAX_TITLE_LENGTH} 个字符。`)
    if (!url || url.length > MAX_URL_LENGTH || !normalizeBookmarkImportUrl(url)) throw new Error(`第 ${index + 1} 个入口网址无效，仅支持 HTTP 或 HTTPS。`)
    if (icon.length > MAX_ICON_LENGTH) throw new Error(`第 ${index + 1} 个入口图标过长。`)
    if (category.length > MAX_CATEGORY_LENGTH) throw new Error(`第 ${index + 1} 个入口分类超过 ${MAX_CATEGORY_LENGTH} 个字符。`)
    const key = normalizeBookmarkImportUrl(url)
    if (seen.has(key)) continue
    seen.add(key)
    bookmarks.push({ title, url: new URL(url).toString(), icon: icon || '↗', category: category || '未分类' })
  }
  return { title: typeof document.title === 'string' ? document.title.slice(0, 80) : '书签导入', bookmarks }
}

export function buildPrivateBookmarkRows(existingBookmarks, importedBookmarks, userId) {
  if (typeof userId !== 'string' || !userId.trim()) throw new Error('登录状态已失效，请重新登录。')
  const existing = new Set((Array.isArray(existingBookmarks) ? existingBookmarks : []).map((item) => normalizeBookmarkImportUrl(item?.url)).filter(Boolean))
  const used = new Set(existing)
  let nextSortOrder = (Array.isArray(existingBookmarks) ? existingBookmarks : []).reduce((max, item) => {
    const value = Number(item?.sort_order)
    return Number.isFinite(value) ? Math.max(max, value) : max
  }, -1) + 1

  return (Array.isArray(importedBookmarks) ? importedBookmarks : []).flatMap((item) => {
    const key = normalizeBookmarkImportUrl(item?.url)
    if (!key || used.has(key)) return []
    used.add(key)
    const row = {
      user_id: userId,
      title: item.title.trim(),
      url: new URL(item.url).toString(),
      icon: item.icon || '↗',
      category: item.category || '未分类',
      is_public: false,
      sort_order: nextSortOrder++,
    }
    return [row]
  })
}

export const MAX_BOOKMARK_IMPORT_FILE_SIZE = 1024 * 1024
