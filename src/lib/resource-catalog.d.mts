export type PublicResource = {
  id: string
  title: string
  url: string
  icon: string
  category: string
  description: string
  keywords?: string
}
export const RESOURCE_CATEGORIES: readonly string[]
export const PUBLIC_RESOURCES: readonly PublicResource[]
export function getResourceCategories(resources?: readonly PublicResource[]): string[]
export function searchPublicResources(resources: readonly PublicResource[], query?: string, category?: string): PublicResource[]
