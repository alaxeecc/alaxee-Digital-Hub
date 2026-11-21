import { widgetRegistry } from '../core/modules/registry.ts'

export type LayoutTemplate = 'balanced' | 'minimal' | 'dashboard'
/** Layout IDs stay data-driven; the registry is the source of supported IDs. */
export type WidgetId = string
export type WidgetSpan = 4 | 5 | 6 | 7 | 8 | 12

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

const widgetDefinitionsByLayoutKey = new Map(
  widgetRegistry.map((widget) => [widget.layoutKey, widget] as const),
)

export const widgetLabels: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(widgetRegistry.map((widget) => [widget.layoutKey, widget.title])),
)

type TemplateWidgetSetting = {
  id: string
  visible: boolean
  span: WidgetSpan
}

type TemplateDefinition = {
  density: DashboardLayout['density']
  widgets: readonly TemplateWidgetSetting[]
}

const templates: Record<LayoutTemplate, TemplateDefinition> = {
  balanced: {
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
    density: 'compact',
    widgets: [
      { id: 'search', visible: true, span: 12 },
      { id: 'hero', visible: true, span: 8 },
      { id: 'bookmarks', visible: true, span: 12 },
      { id: 'weather', visible: false, span: 4 },
      { id: 'workspace', visible: false, span: 4 },
    ],
  },
  dashboard: {
    density: 'comfortable',
    widgets: [
      { id: 'search', visible: true, span: 12 },
      { id: 'hero', visible: true, span: 6 },
      { id: 'weather', visible: true, span: 6 },
      { id: 'bookmarks', visible: true, span: 8 },
      { id: 'workspace', visible: true, span: 4 },
    ],
  },
}

const validSpans: WidgetSpan[] = [4, 5, 6, 7, 8, 12]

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

/**
 * Build the legacy layout format from the code-owned registry.
 * Existing preset order and sizing remain explicit; newly registered widgets
 * are appended using their registry defaults and stay hidden unless opted in.
 */
export function createLayout(template: LayoutTemplate = 'balanced'): DashboardLayout {
  const definition = templates[template]
  const seen = new Set<string>()
  const widgets: DashboardWidget[] = []

  for (const setting of definition.widgets) {
    if (!widgetDefinitionsByLayoutKey.has(setting.id) || seen.has(setting.id)) continue
    seen.add(setting.id)
    widgets.push({
      id: setting.id,
      visible: setting.visible,
      span: setting.span,
    })
  }

  for (const widget of widgetRegistry) {
    if (seen.has(widget.layoutKey)) continue
    widgets.push({
      id: widget.layoutKey,
      visible: widget.defaultVisible ?? false,
      span: widget.defaultSpan,
    })
  }

  return {
    version: 1,
    template,
    density: definition.density,
    widgets,
  }
}

export function normalizeLayout(input: unknown): DashboardLayout {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return createLayout()

  const raw = input as Record<string, unknown>
  const template: LayoutTemplate = raw.template === 'minimal' || raw.template === 'dashboard'
    ? raw.template
    : 'balanced'
  const base = createLayout(template)
  const density: DashboardLayout['density'] = raw.density === 'compact' ? 'compact' : 'comfortable'
  const untouchedBalancedProfiles = [
    [['hero', 8], ['weather', 4], ['bookmarks', 12], ['search', 12], ['workspace', 12]],
    [['hero', 7], ['weather', 5], ['search', 12], ['bookmarks', 8], ['workspace', 4]],
    [['hero', 8], ['weather', 4], ['search', 12], ['bookmarks', 8], ['workspace', 4]],
    [['hero', 8], ['weather', 4], ['search', 12], ['bookmarks', 12], ['workspace', 12]],
    [['search', 12], ['hero', 8], ['weather', 4], ['bookmarks', 8], ['workspace', 4]],
  ] as const
  const rawWidgets = raw.widgets
  const untouchedBalancedDefault = template === 'balanced' && density === 'comfortable'
    && Array.isArray(rawWidgets) && rawWidgets.length === 5
    && untouchedBalancedProfiles.some((profile) => rawWidgets.every((candidate, index) => {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false
      const item = candidate as Record<string, unknown>
      const expected = profile[index]
      return Boolean(expected) && item.id === expected[0] && item.visible === true && Number(item.span) === expected[1]
    }))
  // Migrate only known untouched defaults. Any order, visibility or width edit is user data.
  if (untouchedBalancedDefault) return cloneLayout(base)

  if (!Array.isArray(raw.widgets) || raw.widgets.every((item) => typeof item === 'string')) {
    return { ...base, density, widgets: base.widgets.map((widget) => ({ ...widget })) }
  }

  const supplied = raw.widgets as unknown[]
  const byId = new Map<string, DashboardWidget>()

  for (const candidate of supplied) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue
    const item = candidate as Record<string, unknown>
    if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 128) continue

    const id = item.id
    const registered = widgetDefinitionsByLayoutKey.get(id)
    const defaultSpan = base.widgets.find((widget) => widget.id === id)?.span ?? registered?.defaultSpan ?? 12
    const numericSpan = Number(item.span)
    const span: WidgetSpan = validSpans.includes(numericSpan as WidgetSpan)
      ? numericSpan as WidgetSpan
      : defaultSpan

    // First occurrence wins. Unknown IDs are retained as inert layout data so
    // downgrades do not erase settings created by a newer version of ALAXEE.
    if (!byId.has(id)) {
      byId.set(id, {
        id,
        visible: item.visible !== false,
        span,
      })
    }
  }

  const ordered: DashboardWidget[] = Array.from(byId.values(), (widget) => ({ ...widget }))

  // Add any widgets introduced by this version of the app.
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
