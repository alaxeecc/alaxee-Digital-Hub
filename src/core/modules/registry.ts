import type { ModuleDefinition, WidgetDefinition } from './contract'

const searchModule: ModuleDefinition = {
  id: 'core.search',
  version: '1.0.0',
  apiVersion: 1,
  title: '搜索中心',
  description: '网页搜索和网址直达',
  widgets: [
    {
      id: 'core.search.main',
      layoutKey: 'search',
      moduleId: 'core.search',
      title: '搜索中心',
      description: '网页搜索和网址直达',
      apiVersion: 1,
      defaultSpan: 12,
      load: () => import('../../modules/core/search/SearchWidget.vue'),
    },
  ],
}


const weatherModule: ModuleDefinition = {
  id: 'core.weather',
  version: '1.0.0',
  apiVersion: 1,
  title: '天气',
  description: '当前天气和未来预报',
  widgets: [
    {
      id: 'core.weather.main',
      layoutKey: 'weather',
      moduleId: 'core.weather',
      title: '天气',
      description: '当前天气和未来预报',
      apiVersion: 1,
      defaultSpan: 4,
      load: () => import('../../modules/core/weather/WeatherWidget.vue'),
    },
  ],
}

const heroModule: ModuleDefinition = {
  id: 'core.hero',
  version: '1.0.0',
  apiVersion: 1,
  title: '时间与问候',
  widgets: [{
    id: 'core.hero.main',
    layoutKey: 'hero',
    moduleId: 'core.hero',
    title: '时间与问候',
    apiVersion: 1,
    defaultSpan: 8,
    load: () => import('../../modules/core/hero/HeroWidget.vue'),
  }],
}

const bookmarksModule: ModuleDefinition = {
  id: 'workspace.bookmarks',
  version: '1.0.0',
  apiVersion: 1,
  title: '快捷入口',
  widgets: [{
    id: 'workspace.bookmarks.preview',
    layoutKey: 'bookmarks',
    moduleId: 'workspace.bookmarks',
    title: '快捷入口',
    apiVersion: 1,
    defaultSpan: 12,
    load: () => import('../../modules/workspace/bookmarks/BookmarksWidget.vue'),
  }],
}

const workspaceFocusModule: ModuleDefinition = {
  id: 'workspace.focus',
  version: '1.0.0',
  apiVersion: 1,
  title: '个人工作台入口',
  widgets: [{
    id: 'workspace.focus.preview',
    layoutKey: 'workspace',
    moduleId: 'workspace.focus',
    title: '个人工作台入口',
    apiVersion: 1,
    defaultSpan: 12,
    load: () => import('../../modules/workspace/focus/WorkspaceWidget.vue'),
  }],
}

export const moduleRegistry: readonly ModuleDefinition[] = Object.freeze([
  searchModule,
  weatherModule,
  heroModule,
  bookmarksModule,
  workspaceFocusModule,
])

const widgetDefinitions = moduleRegistry.flatMap((module) => module.widgets ?? [])

export const widgetRegistry: readonly WidgetDefinition[] = Object.freeze(widgetDefinitions)

const dashboardWidgetsByLayoutKey = new Map<string, WidgetDefinition>(
  widgetRegistry.map((widget) => [widget.layoutKey, widget] as const),
)

export function isDashboardWidgetRegistered(layoutKey: string): boolean {
  return dashboardWidgetsByLayoutKey.has(layoutKey)
}

export function getWidgetDefinition(id: string): WidgetDefinition {
  const definition = widgetRegistry.find((widget) => widget.id === id)
  if (!definition) {
    throw new Error(`Unknown ALAXEE widget: ${id}`)
  }
  return definition
}

/** Resolve an existing dashboard layout ID to its code-owned widget definition. */
export function getDashboardWidgetDefinition(layoutKey: string): WidgetDefinition {
  const definition = dashboardWidgetsByLayoutKey.get(layoutKey)
  if (!definition) {
    throw new Error(`No registered dashboard widget for layout ID: ${layoutKey}`)
  }
  return definition
}
