const SUPABASE_HOST_SUFFIX = '.supabase.co'
const PUBLISHABLE_KEY_PATTERN = /^sb_publishable_[A-Za-z0-9_-]+$/

export function getPreviewSupabaseDiagnostics(environment) {
  if (environment?.CF_PAGES !== '1') return null

  const branch = environment.CF_PAGES_BRANCH?.trim()
  if (!branch || branch === 'main') return null

  const configuredUrl = environment.VITE_SUPABASE_URL?.trim()
  const publishableKey = environment.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  let hostname = 'missing'
  let validUrl = false

  if (configuredUrl) {
    try {
      const parsedUrl = new URL(configuredUrl)
      hostname = parsedUrl.hostname || 'missing'
      validUrl = (
        parsedUrl.protocol === 'https:'
        && hostname.endsWith(SUPABASE_HOST_SUFFIX)
        && parsedUrl.pathname === '/'
        && !parsedUrl.search
        && !parsedUrl.hash
        && !parsedUrl.username
        && !parsedUrl.password
      )
    } catch {
      // Invalid build-time URLs are reported without echoing their value.
    }
  }

  const keyStatus = !configuredUrl || !publishableKey
    ? 'missing'
    : validUrl && PUBLISHABLE_KEY_PATTERN.test(publishableKey)
      ? 'configured'
      : 'invalid'

  return { keyStatus, hostname }
}
