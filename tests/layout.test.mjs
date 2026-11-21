import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cloneLayout,
  createLayout,
  createLayoutSettings,
  moveWidget,
  normalizeLayout,
  normalizeLayoutSettings,
  saveLayoutProfile,
  switchLayoutTemplate,
} from '../src/lib/layout.ts'

test('default templates contain all five supported widgets', () => {
  for (const template of ['balanced', 'minimal', 'dashboard']) {
    const layout = createLayout(template)
    assert.equal(layout.template, template)
    assert.equal(layout.widgets.length, 5)
    if (template === 'balanced') {
      assert.deepEqual(layout.widgets.map((widget) => widget.id), ['hero', 'weather', 'search', 'bookmarks', 'workspace'])
      assert.equal(layout.widgets.find((widget) => widget.id === 'search')?.span, 12)
      assert.equal(layout.widgets.find((widget) => widget.id === 'hero')?.span, 8)
      assert.equal(layout.widgets.find((widget) => widget.id === 'weather')?.span, 4)
      assert.equal(layout.widgets.find((widget) => widget.id === 'bookmarks')?.span, 12)
      assert.equal(layout.widgets.find((widget) => widget.id === 'workspace')?.span, 12)
    }
    assert.deepEqual(new Set(layout.widgets.map((widget) => widget.id)), new Set(['hero', 'weather', 'search', 'bookmarks', 'workspace']))
  }
})

test('layout cloning does not share mutable widget objects', () => {
  const original = createLayout('balanced')
  const copy = cloneLayout(original)
  copy.widgets[0].visible = false
  copy.widgets[0].span = 4
  assert.equal(original.widgets[0].visible, true)
  assert.equal(original.widgets[0].id, 'hero')
  assert.equal(original.widgets[0].span, 8)
})

test('normalization removes malformed and duplicate entries, preserves unknown widget settings, and adds missing widgets', () => {
  const normalized = normalizeLayout({
    template: 'dashboard',
    density: 'compact',
    widgets: [
      { id: 'weather', visible: false, span: 6 },
      { id: 'weather', visible: true, span: 12 },
      { id: 'unknown', visible: true, span: 3 },
      { id: 'hero', visible: true, span: 5 },
      { id: 'workspace', visible: true, span: 7 },
    ],
  })
  assert.equal(normalized.template, 'dashboard')
  assert.equal(normalized.density, 'compact')
  assert.deepEqual(normalized.widgets.map((widget) => widget.id), ['weather', 'unknown', 'hero', 'workspace', 'search', 'bookmarks'])
  assert.equal(normalized.widgets[0].visible, false)
  assert.equal(normalized.widgets[0].span, 6)
  assert.equal(normalized.widgets[1].span, 12)
  assert.equal(normalized.widgets[3].span, 7)
  assert.equal(normalized.widgets[1].visible, true)
  assert.equal(normalized.widgets[2].span, 5)
})

test('moving a widget changes order without mutating the source layout', () => {
  const original = createLayout('balanced')
  const moved = moveWidget(original, 0, 2)
  assert.deepEqual(moved.widgets.slice(0, 3).map((widget) => widget.id), ['weather', 'search', 'hero'])
  assert.deepEqual(original.widgets.slice(0, 3).map((widget) => widget.id), ['hero', 'weather', 'search'])
  assert.equal(moveWidget(original, -1, 2).widgets[0].id, 'hero')
})

test('each template profile is saved and restored independently', () => {
  let profiles = createLayoutSettings('balanced')
  const balanced = createLayout('balanced')
  balanced.widgets[0].span = 4
  profiles = saveLayoutProfile(profiles, balanced)

  profiles = switchLayoutTemplate(profiles, 'minimal')
  const minimal = createLayout('minimal')
  minimal.widgets.find((widget) => widget.id === 'search').visible = false
  profiles = saveLayoutProfile(profiles, minimal)

  profiles = switchLayoutTemplate(profiles, 'dashboard')
  const dashboard = createLayout('dashboard')
  dashboard.density = 'compact'
  profiles = saveLayoutProfile(profiles, dashboard)

  assert.equal(profiles.layouts.balanced.widgets[0].span, 4)
  assert.equal(profiles.layouts.minimal.widgets.find((widget) => widget.id === 'search').visible, false)
  assert.equal(profiles.layouts.dashboard.density, 'compact')
  assert.equal(switchLayoutTemplate(profiles, 'balanced').layouts.balanced.widgets[0].span, 4)
  assert.equal(switchLayoutTemplate(profiles, 'minimal').layouts.minimal.widgets.find((widget) => widget.id === 'search').visible, false)
})

test('known untouched balanced defaults migrate to the search-first Home composition', () => {
  const mainDefault = { version: 1, template: 'balanced', density: 'comfortable', widgets: [
    { id: 'hero', visible: true, span: 7 }, { id: 'weather', visible: true, span: 5 },
    { id: 'search', visible: true, span: 12 }, { id: 'bookmarks', visible: true, span: 8 },
    { id: 'workspace', visible: true, span: 4 },
  ] }
  const previousSearchFirstDefault = { version: 1, template: 'balanced', density: 'comfortable', widgets: [
    { id: 'search', visible: true, span: 12 }, { id: 'hero', visible: true, span: 8 },
    { id: 'weather', visible: true, span: 4 }, { id: 'bookmarks', visible: true, span: 8 },
    { id: 'workspace', visible: true, span: 4 },
  ] }
  const earlierDefault = { version: 1, template: 'balanced', density: 'comfortable', widgets: [
    { id: 'hero', visible: true, span: 8 }, { id: 'weather', visible: true, span: 4 },
    { id: 'search', visible: true, span: 12 }, { id: 'bookmarks', visible: true, span: 12 },
    { id: 'workspace', visible: true, span: 12 },
  ] }
  const currentWebsiteFirstDefault = { version: 1, template: 'balanced', density: 'comfortable', widgets: [
    { id: 'hero', visible: true, span: 8 }, { id: 'weather', visible: true, span: 4 },
    { id: 'bookmarks', visible: true, span: 12 }, { id: 'search', visible: true, span: 12 },
    { id: 'workspace', visible: true, span: 12 },
  ] }
  assert.deepEqual(normalizeLayout(mainDefault), createLayout('balanced'))
  assert.deepEqual(normalizeLayout(previousSearchFirstDefault), createLayout('balanced'))
  assert.deepEqual(normalizeLayout(earlierDefault), createLayout('balanced'))
  assert.deepEqual(normalizeLayout(currentWebsiteFirstDefault), createLayout('balanced'))
})

test('an edited previous balanced layout remains unchanged by the default migration', () => {
  const edited = { version: 1, template: 'balanced', density: 'comfortable', widgets: [
    { id: 'hero', visible: true, span: 6 }, { id: 'weather', visible: true, span: 4 },
    { id: 'search', visible: true, span: 12 }, { id: 'bookmarks', visible: true, span: 12 },
    { id: 'workspace', visible: true, span: 12 },
  ] }
  const normalized = normalizeLayout(edited)
  assert.equal(normalized.widgets.find((widget) => widget.id === 'hero')?.span, 6)
  assert.equal(normalized.widgets.find((widget) => widget.id === 'bookmarks')?.span, 12)
  assert.equal(normalized.widgets.find((widget) => widget.id === 'workspace')?.span, 12)
})

test('legacy single-layout settings migrate without losing their customization', () => {
  const legacy = createLayout('minimal')
  legacy.widgets.find((widget) => widget.id === 'hero').span = 4
  const migrated = normalizeLayoutSettings(legacy)
  assert.equal(migrated.activeTemplate, 'minimal')
  assert.equal(migrated.layouts.minimal.widgets.find((widget) => widget.id === 'hero').span, 4)
  assert.equal(migrated.layouts.balanced.template, 'balanced')
  assert.equal(migrated.layouts.dashboard.template, 'dashboard')
})
