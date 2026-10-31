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

export function createLayout(template: LayoutTemplate = 'balanced'): DashboardLayout {
  return structuredClone(templates[template])
}

export function normalizeLayout(input: unknown): DashboardLayout {
  if (!input || typeof input !== 'object') return createLayout()
  const raw = input as Record<string, unknown>
  const template = raw.template === 'minimal' || raw.template === 'dashboard' ? raw.template : 'balanced'
  const base = createLayout(template)
  const density = raw.density === 'compact' ? 'compact' : 'comfortable'

  // v0.1.0 stored widgets as string IDs. Keep that data readable and map it
  // to the richer v1 layout model without requiring a database migration.
  if (!Array.isArray(raw.widgets) || raw.widgets.every((item) => typeof item === 'string')) {
    return { ...base, density }
  }

  const supplied = raw.widgets as Array<Record<string, unknown>>
  const byId = new Map<WidgetId, DashboardWidget>()
  for (const item of supplied) {
    if (!item || typeof item !== 'object' || !widgetIds.includes(item.id as WidgetId)) continue
    const id = item.id as WidgetId
    const span = validSpans.includes(Number(item.span) as WidgetSpan) ? Number(item.span) as WidgetSpan : base.widgets.find((widget) => widget.id === id)?.span || 12
    byId.set(id, { id, visible: item.visible !== false, span })
  }
  const widgets = [
    ...supplied.map((item) => byId.get(item?.id as WidgetId)).filter((item): item is DashboardWidget => Boolean(item)),
    ...base.widgets.filter((item) => !byId.has(item.id)),
  ]
  const unique = widgets.filter((item, index, list) => list.findIndex((candidate) => candidate.id === item.id) === index)
  return { version: 1, template, density, widgets: unique }
}

export function cloneLayout(layout: DashboardLayout): DashboardLayout {
  return structuredClone(layout)
}

export function moveWidget(layout: DashboardLayout, from: number, to: number): DashboardLayout {
  const widgets = [...layout.widgets]
  if (from < 0 || to < 0 || from >= widgets.length || to >= widgets.length || from === to) return layout
  const [item] = widgets.splice(from, 1)
  if (!item) return layout
  widgets.splice(to, 0, item)
  return { ...layout, widgets }
}
