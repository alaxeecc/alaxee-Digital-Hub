export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type SearchProvider = 'google' | 'bing' | 'baidu' | 'duckduckgo'
export type ThemeName = 'dark' | 'light' | 'system'
export type TodoPriority = 'low' | 'normal' | 'high'

type Table<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        { user_id: string; display_name: string; avatar_url: string | null; bio: string; created_at: string; updated_at: string },
        { user_id: string; display_name?: string; avatar_url?: string | null; bio?: string; created_at?: string; updated_at?: string },
        { user_id?: string; display_name?: string; avatar_url?: string | null; bio?: string; created_at?: string; updated_at?: string }
      >
      user_settings: Table<
        { user_id: string; theme: ThemeName; accent: string; search_provider: SearchProvider; weather_city: string; layout: Json; created_at: string; updated_at: string },
        { user_id: string; theme?: ThemeName; accent?: string; search_provider?: SearchProvider; weather_city?: string; layout?: Json; created_at?: string; updated_at?: string },
        { user_id?: string; theme?: ThemeName; accent?: string; search_provider?: SearchProvider; weather_city?: string; layout?: Json; created_at?: string; updated_at?: string }
      >
      bookmarks: Table<
        { id: string; user_id: string; title: string; url: string; icon: string; category: string; is_public: boolean; sort_order: number; created_at: string; updated_at: string },
        { id?: string; user_id?: string; title: string; url: string; icon?: string; category?: string; is_public?: boolean; sort_order?: number; created_at?: string; updated_at?: string },
        { id?: string; user_id?: string; title?: string; url?: string; icon?: string; category?: string; is_public?: boolean; sort_order?: number; created_at?: string; updated_at?: string }
      >
      todos: Table<
        { id: string; user_id: string; title: string; is_completed: boolean; priority: TodoPriority; due_at: string | null; sort_order: number; created_at: string; updated_at: string },
        { id?: string; user_id?: string; title: string; is_completed?: boolean; priority?: TodoPriority; due_at?: string | null; sort_order?: number; created_at?: string; updated_at?: string },
        { id?: string; user_id?: string; title?: string; is_completed?: boolean; priority?: TodoPriority; due_at?: string | null; sort_order?: number; created_at?: string; updated_at?: string }
      >
      notes: Table<
        { id: string; user_id: string; title: string; content: string; is_pinned: boolean; created_at: string; updated_at: string },
        { id?: string; user_id?: string; title?: string; content?: string; is_pinned?: boolean; created_at?: string; updated_at?: string },
        { id?: string; user_id?: string; title?: string; content?: string; is_pinned?: boolean; created_at?: string; updated_at?: string }
      >
      public_pages: Table<
        { user_id: string; slug: string; is_enabled: boolean; display_name: string; bio: string; avatar_url: string | null; public_email: string | null; github_url: string | null; created_at: string; updated_at: string },
        { user_id: string; slug: string; is_enabled?: boolean; display_name?: string; bio?: string; avatar_url?: string | null; public_email?: string | null; github_url?: string | null; created_at?: string; updated_at?: string },
        { user_id?: string; slug?: string; is_enabled?: boolean; display_name?: string; bio?: string; avatar_url?: string | null; public_email?: string | null; github_url?: string | null; created_at?: string; updated_at?: string }
      >
    }
    Views: { [_ in never]: never }
    Functions: {
      get_public_page: {
        Args: { target_slug: string }
        Returns: { slug: string; display_name: string; bio: string; avatar_url: string | null; public_email: string | null; github_url: string | null }[]
      }
      get_public_bookmarks: {
        Args: { target_slug: string }
        Returns: { id: string; title: string; url: string; icon: string; category: string; sort_order: number }[]
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
