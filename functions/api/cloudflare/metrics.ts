import {
  buildWorkersAnalyticsRequest,
  parseWorkersAnalyticsResponse,
} from '../../../src/lib/cloudflare-analytics.mjs'

const EXPECTED_SUPABASE_URL = 'https://kystcwxlqqzgjbdhdmap.supabase.co'

type Environment = {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_PUBLISHABLE_KEY?: string
  SUPABASE_URL?: string
  SUPABASE_PUBLISHABLE_KEY?: string
  ALAXEE_CLOUDFLARE_OWNER_ID?: string
  CLOUDFLARE_ACCOUNT_ID?: string
  CLOUDFLARE_API_TOKEN?: string
}

type PagesFunctionContext = {
  request: Request
  env: Environment
}

type SupabaseBindingsResult =
  | { ok: true; url: string; publishableKey: string }
  | { ok: false; reason: 'supabase_not_configured'; missingBindings: string[] }
  | { ok: false; reason: 'supabase_target_mismatch' }

function jsonResponse(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

function bearerToken(request: Request) {
  const header = request.headers.get('authorization') || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() || ''
}

function isConfigured(value: string | undefined) {
  return typeof value === 'string' && value.trim().length > 0
}

/**
 * Select one complete URL/key pair. Never combine a URL from VITE_* with a
 * key from the legacy aliases (or vice versa).
 *
 * The VITE pair takes precedence when either member is configured. Legacy
 * aliases are used only when both VITE values are absent. This branch targets
 * the Singapore project exclusively; stale Sydney runtime bindings fail
 * closed instead of sending an owner token to the wrong Auth service.
 */
export function resolveSupabaseRuntimeBindings(env: Environment): SupabaseBindingsResult {
  const hasFrontendBinding = isConfigured(env.VITE_SUPABASE_URL)
    || isConfigured(env.VITE_SUPABASE_PUBLISHABLE_KEY)
  const prefix = hasFrontendBinding ? 'VITE_SUPABASE_' : 'SUPABASE_'
  const url = hasFrontendBinding ? env.VITE_SUPABASE_URL : env.SUPABASE_URL
  const publishableKey = hasFrontendBinding
    ? env.VITE_SUPABASE_PUBLISHABLE_KEY
    : env.SUPABASE_PUBLISHABLE_KEY
  const missingBindings: string[] = []

  if (!isConfigured(url)) missingBindings.push(prefix + 'URL')
  if (!isConfigured(publishableKey)) missingBindings.push(prefix + 'PUBLISHABLE_KEY')
  if (missingBindings.length > 0) {
    return { ok: false, reason: 'supabase_not_configured', missingBindings }
  }

  try {
    const parsed = new URL(url!)
    if (
      parsed.origin !== EXPECTED_SUPABASE_URL
      || parsed.protocol !== 'https:'
      || parsed.pathname !== '/'
      || parsed.search
      || parsed.hash
      || parsed.username
      || parsed.password
    ) {
      return { ok: false, reason: 'supabase_target_mismatch' }
    }
  } catch {
    return { ok: false, reason: 'supabase_target_mismatch' }
  }

  return {
    ok: true,
    url: EXPECTED_SUPABASE_URL,
    publishableKey: publishableKey!.trim(),
  }
}

function missingBindings(env: Environment, keys: readonly (keyof Environment)[]) {
  return keys.filter((key) => !isConfigured(env[key]))
}

/**
 * Read-only Cloudflare Workers analytics proxy.
 *
 * Cloudflare API credentials stay in Pages Function runtime secrets.
 * Only the configured ALAXEE owner can read this account-level snapshot.
 */
export async function onRequestGet({ request, env }: PagesFunctionContext): Promise<Response> {
  const accessToken = bearerToken(request)
  if (!accessToken) {
    return jsonResponse(401, { state: 'error', reason: 'unauthorized' })
  }

  const supabaseBindings = resolveSupabaseRuntimeBindings(env)
  if (!supabaseBindings.ok) {
    if (supabaseBindings.reason === 'supabase_target_mismatch') {
      return jsonResponse(503, { state: 'unknown', reason: 'supabase_target_mismatch' })
    }
    return jsonResponse(503, {
      state: 'unknown',
      reason: 'supabase_not_configured',
      missingBindings: supabaseBindings.missingBindings,
    })
  }

  const missingOwnerBinding = missingBindings(env, ['ALAXEE_CLOUDFLARE_OWNER_ID'])
  if (missingOwnerBinding.length > 0) {
    return jsonResponse(503, {
      state: 'unknown',
      reason: 'supabase_not_configured',
      missingBindings: missingOwnerBinding,
    })
  }

  let supabaseUser: { id?: string } | null = null
  try {
    const authResponse = await fetch(`${supabaseBindings.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseBindings.publishableKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    })
    if (!authResponse.ok) {
      return jsonResponse(401, { state: 'error', reason: 'unauthorized' })
    }
    supabaseUser = await authResponse.json() as { id?: string }
  } catch {
    return jsonResponse(503, { state: 'error', reason: 'auth_service_unavailable' })
  }

  if (!supabaseUser?.id || supabaseUser.id !== env.ALAXEE_CLOUDFLARE_OWNER_ID) {
    return jsonResponse(403, { state: 'error', reason: 'forbidden' })
  }

  const missingAnalyticsBindings = missingBindings(env, [
    'CLOUDFLARE_ACCOUNT_ID',
    'CLOUDFLARE_API_TOKEN',
  ])
  if (missingAnalyticsBindings.length > 0) {
    return jsonResponse(503, {
      state: 'unknown',
      reason: 'cloudflare_not_configured',
      missingBindings: missingAnalyticsBindings,
    })
  }

  try {
    const periodEnd = new Date()
    const periodStart = new Date(periodEnd.getTime() - 24 * 60 * 60 * 1000)
    const analyticsRequest = buildWorkersAnalyticsRequest(
      env.CLOUDFLARE_ACCOUNT_ID!,
      periodStart.toISOString(),
      periodEnd.toISOString(),
    )

    const upstream = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN!}`,
        'content-type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(analyticsRequest),
      signal: AbortSignal.timeout(8000),
    })

    if (!upstream.ok) {
      return jsonResponse(502, { state: 'error', reason: 'cloudflare_upstream_error' })
    }

    const payload: unknown = await upstream.json()
    const metrics = parseWorkersAnalyticsResponse(payload)
    return jsonResponse(200, {
      state: 'fresh',
      source: 'cloudflare-graphql',
      period: 'last-24-hours',
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      updatedAt: new Date().toISOString(),
      metrics,
    })
  } catch {
    return jsonResponse(502, { state: 'error', reason: 'cloudflare_upstream_error' })
  }
}
