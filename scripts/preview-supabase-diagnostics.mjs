import { createHash } from 'node:crypto'

const TARGET_PREVIEW_BRANCH = 'fix/supabase-migration-baseline-retry'
const SINGAPORE_SUPABASE_URL = 'https://kystcwxlqqzgjbdhdmap.supabase.co'
// This is the enabled browser-safe Publishable Key for the Singapore project.
const SINGAPORE_PUBLISHABLE_KEY = 'sb_publishable_-dZxmSDDJGTfNrcy7uMmNg_8RKrMzlh'
const SINGAPORE_PUBLISHABLE_KEY_SHA256 = '4d2ab568f16411d7d41907708d27ba25eab4402663b50a659c6e68be94d00bbe'

export function getPreviewSupabaseBuildOverrides(environment) {
  if (environment?.CF_PAGES !== '1') return null
  if (environment.CF_PAGES_BRANCH !== TARGET_PREVIEW_BRANCH) return null

  return {
    VITE_SUPABASE_URL: SINGAPORE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: SINGAPORE_PUBLISHABLE_KEY,
  }
}

export function sha256Hex(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

export function getPreviewSupabaseDiagnostics(
  environment,
  expectedKeySha256 = SINGAPORE_PUBLISHABLE_KEY_SHA256,
) {
  if (environment?.CF_PAGES !== '1') return null

  const branch = environment.CF_PAGES_BRANCH?.trim()
  if (!branch || branch === 'main') return null

  const configuredUrl = environment.VITE_SUPABASE_URL?.trim()
  const publishableKey = environment.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  let hostname = 'missing'
  if (configuredUrl) {
    try {
      const parsedUrl = new URL(configuredUrl)
      if (parsedUrl.protocol === 'https:') hostname = parsedUrl.hostname || 'missing'
    } catch {
      // Invalid build-time URLs are reported as missing without echoing their value.
    }
  }

  if (!configuredUrl || hostname === 'missing' || !publishableKey) {
    return { keyStatus: 'missing', hostname }
  }

  const keyStatus = sha256Hex(publishableKey) === expectedKeySha256
    ? 'match'
    : 'mismatch'

  return { keyStatus, hostname }
}
