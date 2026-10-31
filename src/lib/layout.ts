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
