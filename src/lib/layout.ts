export type LayoutTemplate = 'balanced' | 'minimal' | 'dashboard'
export type WidgetId = 'hero' | 'weather' | 'search' | 'bookmarks' | 'workspace'
export type WidgetSpan = 4 | 6 | 8 | 12

export type DashboardWidget = {
  id: WidgetId
  visible: boolean
  span: WidgetSpan
}

export type DashboardLayout = {
  version: 1
  template: LayoutTemplate
  density: 'comfortable' | 'compact'
  widgets: DashboardWidget[]
}

export const widgetLabels: Record<WidgetId, string> = {
  hero: '时间与问候',
  weather: '天气',
  search: '搜索中心',
  bookmarks: '快捷入口',
  workspace: '个人工作台入口',
}

const templates: Record<LayoutTemplate, DashboardLayout> = {
  balanced: {
    version: 1,
    template: 'balanced',
    density: 'comfortable',
    widgets: [
      { id: 'hero', visible: true, span: 8 },
      { id: 'weather', visible: true, span: 4 },
      { id: 'search', visible: true, span: 12 },
      { id: 'bookmarks', visible: true, span: 12 },
      { id: 'workspace', visible: true, span: 12 },
    ],
  },
  minimal: {
    version: 1,
    template: 'minimal',
    density: 'compact',
    widgets: [
      { id: 'hero', visible: true, span: 8 },
      { id: 'search', visible: true, span: 12 },
      { id: 'bookmarks', visible: true, span: 12 },
      { id: 'weather', visible: false, span: 4 },
      { id: 'workspace', visible: false, span: 4 },
    ],
  },
  dashboard: {
    version: 1,
    template: 'dashboard',
    density: 'comfortable',
    widgets: [
      { id: 'hero', visible: true, span: 6 },
      { id: 'weather', visible: true, span: 6 },
      { id: 'search', visible: true, span: 12 },
      { id: 'bookmarks', visible: true, span: 8 },
      { id: 'workspace', visible: true, span: 4 },
    ],
  },
}

const widgetIds = Object.keys(widgetLabels) as WidgetId[]
const validSpans: WidgetSpan[] = [4, 6, 8, 12]

export function cloneLayout(layout: DashboardLayout): DashboardLayout {
  return {
    version: 1,
    template: layout.template,
    density: layout.density,
    widgets: layout.widgets.map((widget) => ({
      id: widget.id,
      visible: widget.visible,
      span: widget.span,
    })),
  }
}

export function createLayout(template: LayoutTemplate = 'balanced'): DashboardLayout {
  return cloneLayout(templates[template])
}

export function normalizeLayout(input: unknown): DashboardLayout {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return createLayout()

  const raw = input as Record<string, unknown>
  const template: LayoutTemplate = raw.template === 'minimal' || raw.template === 'dashboard'
    ? raw.template
    : 'balanced'
  const base = createLayout(template)
  const density: DashboardLayout['density'] = raw.density === 'compact' ? 'compact' : 'comfortable'

  if (!Array.isArray(raw.widgets) || raw.widgets.every((item) => typeof item === 'string')) {
    return { ...base, density, widgets: base.widgets.map((widget) => ({ ...widget })) }
  }

  const supplied = raw.widgets as unknown[]
  const byId = new Map<WidgetId, DashboardWidget>()

  for (const candidate of supplied) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue
    const item = candidate as Record<string, unknown>
    if (typeof item.id !== 'string' || !widgetIds.includes(item.id as WidgetId)) continue

    const id = item.id as WidgetId
    const defaultSpan = base.widgets.find((widget) => widget.id === id)?.span ?? 12
    const numericSpan = Number(item.span)
    const span: WidgetSpan = validSpans.includes(numericSpan as WidgetSpan)
      ? numericSpan as WidgetSpan
      : defaultSpan

    // First occurrence wins; duplicate IDs are ignored.
    if (!byId.has(id)) {
      byId.set(id, {
        id,
        visible: item.visible !== false,
        span,
      })
    }
  }

  const ordered: DashboardWidget[] = []
  for (const candidate of supplied) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue
    const item = candidate as Record<string, unknown>
    if (typeof item.id !== 'string' || !widgetIds.includes(item.id as WidgetId)) continue
    const widget = byId.get(item.id as WidgetId)
    if (widget && !ordered.some((existing) => existing.id === widget.id)) ordered.push({ ...widget })
  }

  // Add any widgets introduced by a newer version of the app.
  for (const widget of base.widgets) {
    if (!ordered.some((existing) => existing.id === widget.id)) ordered.push({ ...widget })
  }

  return {
    version: 1,
    template,
    density,
    widgets: ordered,
  }
}

export function moveWidget(layout: DashboardLayout, from: number, to: number): DashboardLayout {
  const widgets = layout.widgets.map((widget) => ({ ...widget }))
  if (from < 0 || to < 0 || from >= widgets.length || to >= widgets.length || from === to) {
    return cloneLayout(layout)
  }

  const [item] = widgets.splice(from, 1)
  if (!item) return cloneLayout(layout)
  widgets.splice(to, 0, item)

  return {
    version: 1,
    template: layout.template,
    density: layout.density,
    widgets,
  }
}

export type DashboardLayoutSettings = {
  version: 2
  activeTemplate: LayoutTemplate
  layouts: Record<LayoutTemplate, DashboardLayout>
}

function isLayoutTemplate(value: unknown): value is LayoutTemplate {
  return value === 'balanced' || value === 'minimal' || value === 'dashboard'
}

export function createLayoutSettings(activeTemplate: LayoutTemplate = 'balanced'): DashboardLayoutSettings {
  return {
    version: 2,
    activeTemplate,
    layouts: {
      balanced: createLayout('balanced'),
      minimal: createLayout('minimal'),
      dashboard: createLayout('dashboard'),
    },
  }
}

/**
 * Read both the original single-layout format and the new per-template format.
 * Existing users keep their current customized layout during the upgrade.
 */
export function normalizeLayoutSettings(input: unknown): DashboardLayoutSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return createLayoutSettings()

  const raw = input as Record<string, unknown>
  if (raw.version === 2 && raw.layouts && typeof raw.layouts === 'object' && !Array.isArray(raw.layouts)) {
    const supplied = raw.layouts as Record<string, unknown>
    const layouts: Record<LayoutTemplate, DashboardLayout> = {
      balanced: normalizeLayout(supplied.balanced ?? createLayout('balanced')),
      minimal: normalizeLayout(supplied.minimal ?? createLayout('minimal')),
      dashboard: normalizeLayout(supplied.dashboard ?? createLayout('dashboard')),
    }
    return {
      version: 2,
      activeTemplate: isLayoutTemplate(raw.activeTemplate) ? raw.activeTemplate : 'balanced',
      layouts,
    }
  }

  const legacy = normalizeLayout(input)
  const settings = createLayoutSettings(legacy.template)
  settings.layouts[legacy.template] = cloneLayout(legacy)
  settings.activeTemplate = legacy.template
  return settings
}

/** Save one template without overwriting the user's other template profiles. */
export function saveLayoutProfile(
  settings: DashboardLayoutSettings,
  layout: DashboardLayout,
): DashboardLayoutSettings {
  const next = normalizeLayoutSettings(settings)
  const normalized = normalizeLayout(layout)
  next.layouts[normalized.template] = cloneLayout(normalized)
  next.activeTemplate = normalized.template
  return next
}

/** Change the active template while keeping every saved template profile. */
export function switchLayoutTemplate(
  settings: DashboardLayoutSettings,
  template: LayoutTemplate,
): DashboardLayoutSettings {
  const next = normalizeLayoutSettings(settings)
  next.activeTemplate = template
  return next
}
