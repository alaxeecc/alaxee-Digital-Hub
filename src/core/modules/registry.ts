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
      moduleId: 'core.weather',
      title: '天气',
      description: '当前天气和未来预报',
      apiVersion: 1,
      defaultSpan: 4,
      load: () => import('../../modules/core/weather/WeatherWidget.vue'),
    },
  ],
}

export const moduleRegistry: readonly ModuleDefinition[] = Object.freeze([
  searchModule,
  weatherModule,
])

const widgetDefinitions = moduleRegistry.flatMap((module) => module.widgets ?? [])

export const widgetRegistry: readonly WidgetDefinition[] = Object.freeze(widgetDefinitions)

export function getWidgetDefinition(id: string): WidgetDefinition {
  const definition = widgetRegistry.find((widget) => widget.id === id)
  if (!definition) {
    throw new Error(`Unknown ALAXEE widget: ${id}`)
  }
  return definition
}
