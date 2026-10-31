/**
 * Alaxee Start dashboard layout model.
 *
 * Keep this module framework-agnostic. In particular, cloneLayout() copies
 * the small, known layout schema explicitly so it works with Vue reactive
 * proxies as well as plain objects. structuredClone() cannot clone a Proxy.
 */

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

/** Return an independent plain-data copy of a known layout object. */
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

/** Create a fresh copy of one of the built-in layout templates. */
export function createLayout(template: LayoutTemplate = 'balanced'): DashboardLayout {
  return cloneLayout(templates[template])
}

/**
 * Normalize persisted layout data and keep compatibility with the v0.1
