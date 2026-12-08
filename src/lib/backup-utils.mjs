// 品牌更名：新备份写 ALAXEE，但继续识别历史文件里的旧名字，
// 否则用户之前的备份会全部被判定为「不是本应用的文件」。
export const BACKUP_APP_NAME = 'ALAXEE'
export const LEGACY_BACKUP_APP_NAMES = ['Alaxee Start']
const ACCEPTED_APP_NAMES = [BACKUP_APP_NAME, ...LEGACY_BACKUP_APP_NAMES]
export const BACKUP_FORMAT_VERSION = 1
export const BACKUP_MAX_RECORDS = 5000

const BACKUP_COLLECTIONS = ['bookmarks', 'todos', 'notes']

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function pick(source, fields) {
  if (!isRecord(source)) return null
  const result = {}
  for (const field of fields) {
    if (Object.hasOwn(source, field)) result[field] = source[field]
  }
  return result
}

function pickRows(rows, fields) {
  if (!Array.isArray(rows)) return []
  return rows.filter(isRecord).map((row) => pick(row, fields))
}

const profileFields = ['display_name', 'avatar_url', 'bio', 'created_at', 'updated_at']
const settingsFields = ['theme', 'accent', 'search_provider', 'weather_city', 'layout', 'created_at', 'updated_at']
const publicPageFields = ['slug', 'is_enabled', 'display_name', 'bio', 'avatar_url', 'public_email', 'github_url', 'created_at', 'updated_at']
const bookmarkFields = ['id', 'title', 'url', 'icon', 'category', 'is_public', 'sort_order', 'created_at', 'updated_at']
const todoFields = ['id', 'title', 'is_completed', 'priority', 'due_at', 'sort_order', 'created_at', 'updated_at']
const noteFields = ['id', 'title', 'content', 'is_pinned', 'created_at', 'updated_at']

/** Creates a portable, versioned backup without authentication credentials or user_id columns. */
export function createBackupDocument({ accountId, exportedAt = new Date().toISOString(), profile, settings, publicPage, bookmarks = [], todos = [], notes = [] }) {
  if (typeof accountId !== 'string' || !accountId.trim()) throw new TypeError('缺少账号标识，无法生成备份。')
  const timestamp = new Date(exportedAt)
  if (Number.isNaN(timestamp.getTime())) throw new TypeError('备份时间无效。')

  const data = {
    profile: pick(profile, profileFields),
    settings: pick(settings, settingsFields),
    publicPage: pick(publicPage, publicPageFields),
    bookmarks: pickRows(bookmarks, bookmarkFields),
    todos: pickRows(todos, todoFields),
    notes: pickRows(notes, noteFields),
  }
  for (const collection of BACKUP_COLLECTIONS) {
    if (data[collection].length > BACKUP_MAX_RECORDS) {
      throw new RangeError(`“${collection}”记录超过 ${BACKUP_MAX_RECORDS} 条，无法生成可恢复的备份。`)
    }
  }
  return {
    app: BACKUP_APP_NAME,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: timestamp.toISOString(),
    accountId: accountId.trim(),
    data,
  }
}

function validateProfile(value, expectedAccountId) {
  return value === null || (isRecord(value)
    && typeof value.display_name === 'string' && value.display_name.length >= 1 && value.display_name.length <= 60
    && validAvatarForAccount(value.avatar_url, expectedAccountId)
    && typeof value.bio === 'string' && value.bio.length <= 240
    && validOptionalDate(value.created_at) && validOptionalDate(value.updated_at))
}

function validWallpaperForAccount(value, expectedAccountId) {
  if (value === undefined || value === null) return true
  if (typeof value !== 'string') return false
  const match = value.match(/^storage:wallpapers\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/i)
  return Boolean(match && match[1].toLowerCase() === String(expectedAccountId).toLowerCase())
}

function validateSettings(value, expectedAccountId) {
  if (value === null) return true
  if (!isRecord(value)) return false
  if (!['dark', 'light', 'system'].includes(value.theme)) return false
  if (!['google', 'bing', 'baidu', 'duckduckgo'].includes(value.search_provider)) return false
  if (typeof value.accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.accent)) return false
  if (typeof value.weather_city !== 'string' || value.weather_city.length > 100) return false
  if (!isRecord(value.layout)) return false
  if (isRecord(value.layout.visual) && !validWallpaperForAccount(value.layout.visual.wallpaperRef, expectedAccountId)) return false
  if (!validOptionalDate(value.created_at) || !validOptionalDate(value.updated_at)) return false
  try { return JSON.stringify(value.layout).length <= 1_000_000 } catch { return false }
}

function validatePublicPage(value, expectedAccountId) {
  return value === null || (isRecord(value)
    && typeof value.slug === 'string' && /^[a-z0-9][a-z0-9-]{2,29}$/.test(value.slug)
    && typeof value.is_enabled === 'boolean'
    && typeof value.display_name === 'string' && value.display_name.length <= 60
    && typeof value.bio === 'string' && value.bio.length <= 240
    && validAvatarForAccount(value.avatar_url, expectedAccountId)
    && (value.public_email === null || (typeof value.public_email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.public_email)))
    && (value.github_url === null || (typeof value.github_url === 'string' && /^https:\/\/(www\.)?github\.com\/[A-Za-z0-9-]+\/?$/i.test(value.github_url)))
    && validOptionalDate(value.created_at) && validOptionalDate(value.updated_at))
}

function validId(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function validDate(value, nullable = false) {
  return (nullable && value === null) || (typeof value === 'string' && !Number.isNaN(Date.parse(value)))
}

function validOptionalDate(value) {
  return value === undefined || validDate(value)
}

function validHttpsOrNull(value) {
  if (value === null) return true
  if (typeof value !== 'string' || value.length > 2048) return false
  try { return new URL(value).protocol === 'https:' } catch { return false }
}

function validAvatarForAccount(value, expectedAccountId) {
  if (validHttpsOrNull(value)) return true
  if (typeof value !== 'string' || !value.startsWith('storage:avatars/')) return false
  const path = value.slice('storage:avatars/'.length)
  const pattern = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:webp|png|jpg)$/i
  const match = path.match(pattern)
  return Boolean(match && match[1].toLowerCase() === expectedAccountId.toLowerCase())
}

function validateRows(rows, kind) {
  if (!Array.isArray(rows) || rows.length > BACKUP_MAX_RECORDS) return false
  const seen = new Set()
  return rows.every((row) => {
    if (!isRecord(row) || !validId(row.id) || seen.has(row.id)) return false
    seen.add(row.id)
    if (kind === 'bookmarks') {
      return typeof row.title === 'string' && row.title.length >= 1 && row.title.length <= 80
        && typeof row.url === 'string' && (() => { try { return ['http:', 'https:'].includes(new URL(row.url).protocol) } catch { return false } })()
        && typeof row.icon === 'string' && row.icon.length <= 32
        && typeof row.category === 'string' && row.category.length <= 40
        && typeof row.is_public === 'boolean' && Number.isInteger(row.sort_order)
        && validOptionalDate(row.created_at) && validOptionalDate(row.updated_at)
    }
    if (kind === 'todos') {
      return typeof row.title === 'string' && row.title.length >= 1 && row.title.length <= 240
        && typeof row.is_completed === 'boolean' && ['low', 'normal', 'high'].includes(row.priority)
        && validDate(row.due_at, true) && Number.isInteger(row.sort_order)
        && validOptionalDate(row.created_at) && validOptionalDate(row.updated_at)
    }
    return typeof row.title === 'string' && row.title.length <= 120
      && typeof row.content === 'string' && row.content.length <= 50000
      && typeof row.is_pinned === 'boolean'
      && validOptionalDate(row.created_at) && validOptionalDate(row.updated_at)
  })
}

/** Validates and sanitizes a backup before any database write is attempted. */
export function validateBackupDocument(input, expectedAccountId) {
  if (!isRecord(input)) return { valid: false, error: '备份文件格式不正确。' }
  if (!ACCEPTED_APP_NAMES.includes(String(input.app))) return { valid: false, error: '这不是 ALAXEE 的备份文件。' }
  if (input.formatVersion !== BACKUP_FORMAT_VERSION) return { valid: false, error: '备份文件版本不受支持。请使用相同或更新版本的 ALAXEE。' }
  if (typeof expectedAccountId !== 'string' || input.accountId !== expectedAccountId) {
    return { valid: false, error: '账号不匹配。只能恢复到生成这份备份时使用的同一个账号。' }
  }
  if (!validDate(input.exportedAt) || !isRecord(input.data)) return { valid: false, error: '备份文件缺少必要信息或导出时间无效。' }

  const data = input.data
  if (!Object.hasOwn(data, 'profile') || !Object.hasOwn(data, 'settings') || !Object.hasOwn(data, 'publicPage')) {
    return { valid: false, error: '备份文件缺少账号设置数据。' }
  }
  if (!validateProfile(data.profile, input.accountId) || !validateSettings(data.settings, input.accountId) || !validatePublicPage(data.publicPage, input.accountId)) {
    return { valid: false, error: '个人资料或设置数据不完整，已取消恢复。' }
  }
  for (const collection of BACKUP_COLLECTIONS) {
    if (!validateRows(data[collection], collection)) return { valid: false, error: `“${collection}”数据格式不正确或记录数量超出限制。` }
  }

  const safeData = {
    profile: pick(data.profile, profileFields),
    settings: pick(data.settings, settingsFields),
    publicPage: pick(data.publicPage, publicPageFields),
    bookmarks: pickRows(data.bookmarks, bookmarkFields),
    todos: pickRows(data.todos, todoFields),
    notes: pickRows(data.notes, noteFields),
  }
  return {
    valid: true,
    accountId: input.accountId,
    data: safeData,
    summary: {
      bookmarks: safeData.bookmarks.length,
      todos: safeData.todos.length,
      notes: safeData.notes.length,
      hasProfile: Boolean(safeData.profile),
      hasSettings: Boolean(safeData.settings),
      hasPublicPage: Boolean(safeData.publicPage),
    },
  }
}

/** Reattaches the active account ID; IDs from another account can never be restored. */
export function buildRestorePlan(data, accountId) {
  if (typeof accountId !== 'string' || !accountId.trim()) throw new TypeError('当前账号无效，无法恢复备份。')
  const attach = (row) => row ? { ...row, user_id: accountId } : null
  const attachMany = (rows) => rows.map((row) => ({ ...row, user_id: accountId }))
  return {
    profile: attach(data.profile),
    settings: attach(data.settings),
    publicPage: attach(data.publicPage),
    bookmarks: attachMany(data.bookmarks),
    todos: attachMany(data.todos),
    notes: attachMany(data.notes),
  }
}
