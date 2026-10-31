export type ImportedBookmark = { title: string; url: string; icon: string; category: string }
export type PrivateBookmarkRow = ImportedBookmark & { user_id: string; is_public: false; sort_order: number }
export function normalizeBookmarkImportUrl(value: unknown): string
export function parseBookmarkImportDocument(input: unknown): { title: string; bookmarks: ImportedBookmark[] }
export function buildPrivateBookmarkRows(existingBookmarks: unknown[], importedBookmarks: ImportedBookmark[], userId: string): PrivateBookmarkRow[]
export const MAX_BOOKMARK_IMPORT_FILE_SIZE: number
