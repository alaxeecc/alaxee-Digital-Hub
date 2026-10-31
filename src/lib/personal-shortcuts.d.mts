export type PersonalShortcut = {
  id: string
  title: string
  url: string
  icon: string
  category: string
  is_public: false
}

export type ExistingShortcut = {
  url: string
  sort_order?: number
}

export const PERSONAL_SHORTCUTS: readonly PersonalShortcut[]
export function normalizeShortcutUrl(value: unknown): string
export function getMissingPersonalShortcuts(
  existingBookmarks?: ExistingShortcut[],
  presets?: readonly PersonalShortcut[],
): PersonalShortcut[]
export function buildPersonalShortcutRows(
  existingBookmarks: ExistingShortcut[],
  selectedIds: string[],
  presets?: readonly PersonalShortcut[],
): Array<Omit<PersonalShortcut, 'id'> & { sort_order: number }>
