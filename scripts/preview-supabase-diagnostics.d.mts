export interface PreviewSupabaseBuildEnvironment {
  readonly CF_PAGES?: string
  readonly CF_PAGES_BRANCH?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

export interface PreviewSupabaseDiagnostics {
  readonly keyStatus: 'configured' | 'invalid' | 'missing'
  readonly hostname: string
}

/**
 * Describes the raw Cloudflare Pages Preview build inputs.
 * It does not replace, override or expose the configured URL or key.
 */
export function getPreviewSupabaseDiagnostics(
  environment: Readonly<PreviewSupabaseBuildEnvironment> | null | undefined,
): PreviewSupabaseDiagnostics | null
