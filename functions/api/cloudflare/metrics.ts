import {
  buildWorkersAnalyticsRequest,
  parseWorkersAnalyticsResponse,
} from '../../../src/lib/cloudflare-analytics.mjs'

type Environment = {
  SUPABASE_URL?: string
  SUPABASE_PUBLISHABLE_KEY?: string
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_PUBLISHABLE_KEY?: string
  ALAXEE_CLOUDFLARE_OWNER_ID?: string
  CLOUDFLARE_ACCOUNT_ID?: string
  CLOUDFLARE_API_TOKEN?: string
}

type PagesFunctionContext = {
  request: Request
  env: Environment
}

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

  // Prefer dedicated Function bindings. The VITE_* values are public
  // project URL / Publishable key values and provide a compatibility fallback
  // for Pages environments that only have the frontend bindings configured.
  const supabaseBindings = {
    SUPABASE_URL: isConfigured(env.SUPABASE_URL) ? env.SUPABASE_URL : env.VITE_SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: isConfigured(env.SUPABASE_PUBLISHABLE_KEY)
      ? env.SUPABASE_PUBLISHABLE_KEY
      : env.VITE_SUPABASE_PUBLISHABLE_KEY,
    ALAXEE_CLOUDFLARE_OWNER_ID: env.ALAXEE_CLOUDFLARE_OWNER_ID,
  }
  const missingSupabaseBindings = missingBindings(supabaseBindings, [
    'SUPABASE_URL',
    'SUPABASE_PUBLISHABLE_KEY',
    'ALAXEE_CLOUDFLARE_OWNER_ID',
  ])
  if (missingSupabaseBindings.length > 0) {
    return jsonResponse(503, {
      state: 'unknown',
      reason: 'supabase_not_configured',
      missingBindings: missingSupabaseBindings,
    })
  }

  let supabaseUser: { id?: string } | null = null
  try {
    const supabaseBaseUrl = supabaseBindings.SUPABASE_URL!.replace(/\/$/, '')
    const authResponse = await fetch(`${supabaseBaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseBindings.SUPABASE_PUBLISHABLE_KEY!,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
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
