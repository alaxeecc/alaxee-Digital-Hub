import type { Json } from './database.types'

export type WorkspaceDashboardWidgetId =
  | 'bookmarks'
  | 'pending-todos'
  | 'completed-todos'
  | 'notes'
  | 'cloudflare-analytics'

export type WorkspaceDashboardSpan = 3 | 6 | 12

export type WorkspaceDashboardWidget = {
  id: string
  visible: boolean
  span: WorkspaceDashboardSpan
}

export type WorkspaceDashboardLayout = {
  version: 1
  widgets: WorkspaceDashboardWidget[]
}

const defaultWidgets: readonly WorkspaceDashboardWidget[] = [
  { id: 'bookmarks', visible: true, span: 3 },
  { id: 'pending-todos', visible: true, span: 3 },
  { id: 'completed-todos', visible: true, span: 3 },
  { id: 'notes', visible: true, span: 3 },
  { id: 'cloudflare-analytics', visible: false, span: 6 },
]

const defaultSpanById = new Map(defaultWidgets.map((widget) => [widget.id, widget.span]))
const validSpans: readonly WorkspaceDashboardSpan[] = [3, 6, 12]

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function createWorkspaceDashboardLayout(): WorkspaceDashboardLayout {
  return { version: 1, widgets: defaultWidgets.map((widget) => ({ ...widget })) }
}

export function cloneWorkspaceDashboardLayout(layout: WorkspaceDashboardLayout): WorkspaceDashboardLayout {
  return {
    version: 1,
    widgets: layout.widgets.map((widget) => ({ ...widget })),
  }
}

/**
 * Normalize the Workspace overview separately from Home dashboard profiles.
 * Unknown IDs are retained as inert settings so a future version can restore them.
 */
export function normalizeWorkspaceDashboardLayout(input: unknown): WorkspaceDashboardLayout {
  if (!isRecord(input) || !Array.isArray(input.widgets)) return createWorkspaceDashboardLayout()

  const widgets: WorkspaceDashboardWidget[] = []
  const seen = new Set<string>()

  for (const candidate of input.widgets.slice(0, 40)) {
    if (!isRecord(candidate) || typeof candidate.id !== 'string') continue
    const id = candidate.id.trim()
    if (!id || id.length > 128 || seen.has(id)) continue
    seen.add(id)

    const numericSpan = Number(candidate.span)
    const span = validSpans.includes(numericSpan as WorkspaceDashboardSpan)
      ? numericSpan as WorkspaceDashboardSpan
      : defaultSpanById.get(id) ?? 12

    widgets.push({
      id,
      visible: candidate.visible !== false,
      span,
    })
  }

  for (const widget of defaultWidgets) {
    if (!seen.has(widget.id)) widgets.push({ ...widget })
  }

  return { version: 1, widgets }
}

export function moveWorkspaceDashboardWidget(
  layout: WorkspaceDashboardLayout,
  widgetId: string,
  offset: -1 | 1,
): WorkspaceDashboardLayout {
  const widgets = layout.widgets.map((widget) => ({ ...widget }))
  const from = widgets.findIndex((widget) => widget.id === widgetId)
  const to = from + offset

  if (from < 0 || to < 0 || to >= widgets.length) return cloneWorkspaceDashboardLayout(layout)

  const [moving] = widgets.splice(from, 1)
  if (!moving) return cloneWorkspaceDashboardLayout(layout)
  widgets.splice(to, 0, moving)

  return { version: 1, widgets }
}

/** Workspace dashboard settings live in their own JSONB namespace. */
export function readWorkspaceDashboard(layoutValue: unknown): WorkspaceDashboardLayout {
  if (!isRecord(layoutValue)) return createWorkspaceDashboardLayout()
  return normalizeWorkspaceDashboardLayout(layoutValue.workspaceDashboard)
}

/** Merge Workspace dashboard changes without replacing Home layouts or Workspace favorites. */
export function writeWorkspaceDashboard(
  layoutValue: unknown,
  dashboard: WorkspaceDashboardLayout,
): Json {
  const base = isRecord(layoutValue) ? { ...layoutValue } : {}
  base.workspaceDashboard = normalizeWorkspaceDashboardLayout(dashboard)
  return base as Json
}
