export const PREVIEW_MATERIAL_RECIPES = Object.freeze([
  'paper-board',
  'print-flat',
  'instrument',
])

const PREVIEW_HOST_SUFFIX = '.alaxee-start.pages.dev'
const PREVIEW_QUERY_PARAMETER = 'alaxee-material'

/**
 * Resolve a non-persisted material experiment from a Cloudflare Pages Preview URL.
 * Production domains and the project apex pages.dev domain are intentionally excluded.
 */
export function resolvePreviewMaterialRecipe(locationLike) {
  if (!locationLike || typeof locationLike.hostname !== 'string') return null

  const hostname = locationLike.hostname.toLowerCase()
  if (!hostname.endsWith(PREVIEW_HOST_SUFFIX) || hostname === 'alaxee-start.pages.dev') return null
  if (locationLike.pathname !== '/') return null

  const params = new URLSearchParams(typeof locationLike.search === 'string' ? locationLike.search : '')
  const values = params.getAll(PREVIEW_QUERY_PARAMETER)
  if (values.length !== 1) return null

  const recipe = values[0]
  return PREVIEW_MATERIAL_RECIPES.includes(recipe) ? recipe : null
}

/**
 * Apply only a transient HTML attribute. This deliberately never touches storage,
 * user settings, layout profiles or the persisted visual preset.
 */
export function applyPreviewMaterialExperiment(locationLike, rootElement) {
  if (!rootElement || typeof rootElement.setAttribute !== 'function' || typeof rootElement.removeAttribute !== 'function') {
    return null
  }

  const recipe = resolvePreviewMaterialRecipe(locationLike)
  if (recipe) rootElement.setAttribute('data-material-recipe', recipe)
  else rootElement.removeAttribute('data-material-recipe')
  return recipe
}
