export type BackupSummary = {
  bookmarks: number
  todos: number
  notes: number
  hasProfile: boolean
  hasSettings: boolean
  hasPublicPage: boolean
}
export type ValidBackup = {
  valid: true
  accountId: string
  data: {
    profile: Record<string, unknown> | null
    settings: Record<string, unknown> | null
    publicPage: Record<string, unknown> | null
    bookmarks: Array<Record<string, unknown>>
    todos: Array<Record<string, unknown>>
    notes: Array<Record<string, unknown>>
  }
  summary: BackupSummary
}
export type InvalidBackup = { valid: false; error: string }
export declare function createBackupDocument(input: {
  accountId: string
  exportedAt?: string
  profile: unknown
  settings: unknown
  publicPage: unknown
  bookmarks?: unknown[]
  todos?: unknown[]
  notes?: unknown[]
}): Record<string, unknown>
export declare function validateBackupDocument(input: unknown, expectedAccountId: string): ValidBackup | InvalidBackup
export declare function buildRestorePlan(data: ValidBackup['data'], accountId: string): {
  profile: (Record<string, unknown> & { user_id: string }) | null
  settings: (Record<string, unknown> & { user_id: string }) | null
  publicPage: (Record<string, unknown> & { user_id: string }) | null
  bookmarks: Array<Record<string, unknown> & { user_id: string }>
  todos: Array<Record<string, unknown> & { user_id: string }>
  notes: Array<Record<string, unknown> & { user_id: string }>
}
