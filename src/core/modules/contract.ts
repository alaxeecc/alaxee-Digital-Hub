import type { Component, InjectionKey } from 'vue'

export const WIDGET_API_VERSION = 1 as const

export type WidgetApiVersion = typeof WIDGET_API_VERSION
export type WidgetSpan = 4 | 5 | 6 | 7 | 8 | 12

export interface WidgetHostContext {
  readonly widgetInstanceId: string
  readonly moduleId: string
  readonly widgetId: string
  readonly apiVersion: WidgetApiVersion
}

export const widgetHostContextKey: InjectionKey<Readonly<WidgetHostContext>> =
  Symbol('alaxee:widget-host-context')

export interface WidgetDefinition {
  readonly id: string
  /** Maps this widget to an existing dashboard layout ID during the v0.4 compatibility migration. */
  readonly layoutKey: string
  readonly moduleId: string
  readonly title: string
  readonly description?: string
  readonly apiVersion: WidgetApiVersion
  readonly defaultSpan: WidgetSpan
  /** New widgets are hidden by default unless a layout preset explicitly includes them. */
  readonly defaultVisible?: boolean
  /**
   * Only local, statically bundled components are allowed in the first runtime.
   * Do not resolve component URLs or executable source from user-controlled data.
   */
  readonly load: () => Promise<{ default: Component }>
}

export interface ModuleDefinition {
  readonly id: string
  readonly version: string
  readonly apiVersion: WidgetApiVersion
  readonly title: string
  readonly description?: string
  readonly widgets?: readonly WidgetDefinition[]
}

export type WidgetComponentProps = Readonly<Record<string, unknown>>
