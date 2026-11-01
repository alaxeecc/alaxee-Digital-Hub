import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  PREVIEW_MATERIAL_RECIPES,
  applyPreviewMaterialExperiment,
  resolvePreviewMaterialRecipe,
} from '../src/lib/material-experiments.mjs'
import { VISUAL_PRESET_IDS, normalizeVisualPreferences } from '../src/lib/visual-preferences.mjs'

const previewLocation = (search, hostname = 'feature-preview.alaxee-start.pages.dev', pathname = '/') => ({
  hostname,
  pathname,
  search,
})

test('allows only the three reviewed material experiments on project Preview subdomains', () => {
  assert.deepEqual(PREVIEW_MATERIAL_RECIPES, ['paper-board', 'print-flat', 'instrument'])
  for (const recipe of PREVIEW_MATERIAL_RECIPES) {
    assert.equal(resolvePreviewMaterialRecipe(previewLocation('?alaxee-material=' + recipe)), recipe)
  }
})

test('blocks production domains, the pages.dev apex, lookalike domains and non-home routes', () => {
  assert.equal(resolvePreviewMaterialRecipe(previewLocation('?alaxee-material=paper-board', 'alaxee.cc')), null)
  assert.equal(resolvePreviewMaterialRecipe(previewLocation('?alaxee-material=paper-board', 'alaxee-start.pages.dev')), null)
  assert.equal(resolvePreviewMaterialRecipe(previewLocation('?alaxee-material=paper-board', 'feature.alaxee-start.pages.dev.evil.example')), null)
  assert.equal(resolvePreviewMaterialRecipe(previewLocation('?alaxee-material=paper-board', 'feature.alaxee-start.pages.dev', '/workspace')), null)
})

test('rejects unknown and duplicated experiment query parameters', () => {
  assert.equal(resolvePreviewMaterialRecipe(previewLocation('?alaxee-material=unknown')), null)
  assert.equal(resolvePreviewMaterialRecipe(previewLocation('?alaxee-material=paper-board&alaxee-material=instrument')), null)
})

test('applies and clears only the transient root attribute', () => {
  const attributes = new Map()
  const root = {
    setAttribute(name, value) { attributes.set(name, value) },
    removeAttribute(name) { attributes.delete(name) },
  }

  assert.equal(applyPreviewMaterialExperiment(previewLocation('?alaxee-material=print-flat'), root), 'print-flat')
  assert.equal(attributes.get('data-material-recipe'), 'print-flat')
  assert.equal(applyPreviewMaterialExperiment(previewLocation('?alaxee-material=bad', 'alaxee.cc'), root), null)
  assert.equal(attributes.has('data-material-recipe'), false)
})

test('experimental recipe IDs never become persisted visual preset IDs', () => {
  assert.deepEqual(VISUAL_PRESET_IDS, ['aurora', 'solstice', 'prism', 'nocturne', 'observatory', 'atelier'])
  for (const recipe of PREVIEW_MATERIAL_RECIPES) {
    assert.equal(normalizeVisualPreferences({ preset: recipe }).preset, 'aurora')
  }
})

test('shared material CSS exposes all five semantic roles while retaining legacy glass defaults', async () => {
  const css = await readFile(new URL('../src/styles/visual-materials.css', import.meta.url), 'utf8')
  for (const role of ['primary', 'secondary', 'interactive', 'inset', 'overlay']) {
    assert.match(css, new RegExp('--alaxee-material-' + role + '-'))
  }
  assert.match(css, /--alaxee-glass-surface: rgba\(18, 28, 51, \.64\)/)
  assert.match(css, /--alaxee-glass-radius: 16px/)
  assert.match(css, /--alaxee-material-primary-surface: var\(--alaxee-glass-surface\)/)
  assert.match(css, /--alaxee-material-secondary-surface: var\(--alaxee-glass-surface-raised\)/)
  assert.match(css, /:root\[data-material-recipe='paper-board'\] \.home-view/)
  assert.match(css, /:root\[data-material-recipe='print-flat'\] \.home-view/)
  assert.match(css, /:root\[data-material-recipe='instrument'\] \.home-view/)
})

test('Preview experiment IDs are not added to the user-facing theme preference module', async () => {
  const preferences = await readFile(new URL('../src/lib/visual-preferences.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(preferences, /paper-board|print-flat|instrument/)
})
