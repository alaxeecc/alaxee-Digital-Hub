import type { Database } from './database.types.js'

export type QuickActionKind = 'bookmark' | 'todo' | 'note'
export type QuickActionForm = {
  title?: string
  url?: string
  icon?: string
  category?: string
  priority?: string
  due_at?: string
  content?: string
}
export function normalizeQuickActionUrl(value: unknown): string
export function buildQuickActionPayload(
  kind: 'bookmark', form: QuickActionForm, userId: string, sortOrder?: number,
): Database['public']['Tables']['bookmarks']['Insert']
export function buildQuickActionPayload(
  kind: 'todo', form: QuickActionForm, userId: string,
): Database['public']['Tables']['todos']['Insert']
export function buildQuickActionPayload(
  kind: 'note', form: QuickActionForm, userId: string,
): Database['public']['Tables']['notes']['Insert']
