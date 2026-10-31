const allowedPriorities = new Set(['low', 'normal', 'high'])

function requiredText(value, label, maxLength) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) throw new Error(`请填写${label}。`)
  if (text.length > maxLength) throw new Error(`${label}不能超过 ${maxLength} 个字符。`)
  return text
}

export function normalizeQuickActionUrl(value) {
  let candidate = typeof value === 'string' ? value.trim() : ''
  if (!candidate) throw new Error('请填写网站网址。')
  if (/^[a-z][a-z0-9+.-]*:/i.test(candidate) && !/^https?:\/\//i.test(candidate)) {
    throw new Error('只支持 HTTP 或 HTTPS 网站地址。')
  }
  if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`
  let parsed
  try { parsed = new URL(candidate) } catch { throw new Error('网址格式不正确，请检查后重试。') }
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) throw new Error('只支持 HTTP 或 HTTPS 网站地址。')
  return parsed.toString()
}

/** Build a user-scoped Supabase row for the global quick-action dialog. */
export function buildQuickActionPayload(kind, form, userId, sortOrder = 0) {
  if (typeof userId !== 'string' || !userId.trim()) throw new Error('登录状态已失效，请重新登录。')
  if (!form || typeof form !== 'object') throw new Error('表单内容无效，请重新填写。')

  if (kind === 'bookmark') {
    const title = requiredText(form.title, '入口名称', 80)
    const category = (typeof form.category === 'string' ? form.category.trim() : '') || '常用'
    const icon = (typeof form.icon === 'string' ? form.icon.trim() : '') || '↗'
    if (category.length > 40) throw new Error('分类名称不能超过 40 个字符。')
    if (icon.length > 32) throw new Error('图标内容不能超过 32 个字符。')
    const order = Number.isInteger(sortOrder) && sortOrder >= 0 ? sortOrder : 0
    return {
      user_id: userId,
      title,
      url: normalizeQuickActionUrl(form.url),
      icon,
      category,
      is_public: false,
      sort_order: order,
    }
  }

  if (kind === 'todo') {
    const title = requiredText(form.title, '待办内容', 240)
    const priority = allowedPriorities.has(form.priority) ? form.priority : 'normal'
    let due_at = null
    if (typeof form.due_at === 'string' && form.due_at.trim()) {
      const date = new Date(form.due_at)
      if (Number.isNaN(date.getTime())) throw new Error('截止时间无效，请重新选择。')
      due_at = date.toISOString()
    }
    return { user_id: userId, title, priority, due_at }
  }

  if (kind === 'note') {
    const content = requiredText(form.content, '笔记内容', 50_000)
    const title = typeof form.title === 'string' ? form.title.trim() : ''
    if (title.length > 120) throw new Error('笔记标题不能超过 120 个字符。')
    return { user_id: userId, title: title || '随手记', content, is_pinned: false }
  }

  throw new Error('不支持的快速操作类型。')
}
