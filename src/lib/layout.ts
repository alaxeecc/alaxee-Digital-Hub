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
  // Vue's ref() deeply wraps objects in reactive Proxies. structuredClone()
  // throws DataCloneError when given a Proxy, which made the layout editor
  // appear unresponsive when openLayoutEditor() tried to clone layout.value.
  // Copy this small, known schema explicitly so both plain objects and Vue
  // reactive objects are supported.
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

export function moveWidget(layout: DashboardLayout, from: number, to: number): DashboardLayout {
  const widgets = [...layout.widgets]
  if (from < 0 || to < 0 || from >= widgets.length || to >= widgets.length || from === to) return layout
  const [item] = widgets.splice(from, 1)
  if (!item) return layout
  widgets.splice(to, 0, item)
  return { ...layout, widgets }
}
