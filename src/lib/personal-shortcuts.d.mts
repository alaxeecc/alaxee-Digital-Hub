export type PersonalShortcut = { id: string; title: string; url: string; icon: string; category: string; is_public: false }
export const PERSONAL_SHORTCUTS: readonly PersonalShortcut[]
export function normalizeShortcutUrl(value: unknown): string
export function getMissingPersonalShortcuts(existingBookmarks?: unknown[], presets?: readonly PersonalShortcut[]): PersonalShortcut[]
export function buildPersonalShortcutRows(existingBookmarks: unknown[], selectedIds: unknown[], presets?: readonly PersonalShortcut[]): Array<Omit<PersonalShortcut, 'id'> & { sort_order: number }>
