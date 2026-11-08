export interface PreviewSupabaseBuildEnvironment {
  readonly CF_PAGES?: string
  readonly CF_PAGES_BRANCH?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

export interface PreviewSupabaseBuildOverrides {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
}

export interface PreviewSupabaseDiagnostics {
  readonly keyStatus: 'match' | 'mismatch' | 'missing'
  readonly hostname: string
}

export function getPreviewSupabaseBuildOverrides(
  environment: Readonly<PreviewSupabaseBuildEnvironment> | null | undefined,
): PreviewSupabaseBuildOverrides | null

export function sha256Hex(value: string): string

export function getPreviewSupabaseDiagnostics(
  environment: Readonly<PreviewSupabaseBuildEnvironment> | null | undefined,
  expectedKeySha256?: string,
): PreviewSupabaseDiagnostics | null
