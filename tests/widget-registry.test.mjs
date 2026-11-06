import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getDashboardWidgetDefinition,
  isDashboardWidgetRegistered,
  moduleRegistry,
  widgetRegistry,
} from '../src/core/modules/registry.ts'
import { createLayout, widgetLabels } from '../src/lib/layout.ts'

test('module and widget identifiers are unique and every widget has a local loader', () => {
  assert.equal(new Set(moduleRegistry.map((module) => module.id)).size, moduleRegistry.length)
  assert.equal(new Set(widgetRegistry.map((widget) => widget.id)).size, widgetRegistry.length)
  assert.equal(new Set(widgetRegistry.map((widget) => widget.layoutKey)).size, widgetRegistry.length)

  for (const widget of widgetRegistry) {
    assert.equal(typeof widget.load, 'function')
    assert.equal(widget.apiVersion, 1)
  }
})

test('dashboard layout keys, labels and definitions come from the same registry', () => {
  for (const widget of widgetRegistry) {
    assert.equal(isDashboardWidgetRegistered(widget.layoutKey), true)
    assert.equal(getDashboardWidgetDefinition(widget.layoutKey).id, widget.id)
    assert.equal(widgetLabels[widget.layoutKey], widget.title)
  }
  assert.equal(isDashboardWidgetRegistered('not-registered'), false)
})

test('every registered dashboard widget appears in every default layout profile', () => {
  const registeredKeys = widgetRegistry.map((widget) => widget.layoutKey).sort()

  for (const template of ['balanced', 'minimal', 'dashboard']) {
    const layout = createLayout(template)
    assert.deepEqual(layout.widgets.map((widget) => widget.id).sort(), registeredKeys)
  }
})
