export type PreviewMaterialRecipe = 'paper-board' | 'print-flat' | 'instrument'

export interface PreviewMaterialLocation {
  hostname: string
  pathname: string
  search?: string
}

export interface MaterialExperimentRoot {
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

export const PREVIEW_MATERIAL_RECIPES: readonly PreviewMaterialRecipe[]

export function resolvePreviewMaterialRecipe(
  locationLike: PreviewMaterialLocation | null | undefined,
): PreviewMaterialRecipe | null

export function applyPreviewMaterialExperiment(
  locationLike: PreviewMaterialLocation | null | undefined,
  rootElement: MaterialExperimentRoot | null | undefined,
): PreviewMaterialRecipe | null
