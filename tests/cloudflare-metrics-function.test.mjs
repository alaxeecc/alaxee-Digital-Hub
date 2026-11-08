import test from 'node:test'
import assert from 'node:assert/strict'
import { onRequestGet } from '../functions/api/cloudflare/metrics.ts'

const ownerId = '8f6d1c2a-11a2-4d4b-88ae-0123456789ab'
const singaporeUrl = 'https://kystcwxlqqzgjbdhdmap.supabase.co'
const baseEnvironment = {
  SUPABASE_URL: singaporeUrl,
  SUPABASE_PUBLISHABLE_KEY: 'legacy-singapore-publishable-key',
  ALAXEE_CLOUDFLARE_OWNER_ID: ownerId,
  CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  CLOUDFLARE_API_TOKEN: 'server-only-cloudflare-token',
}

function makeRequest(token = 'valid-supabase-token') {
  return new Request('https://alaxee-start.pages.dev/api/cloudflare/metrics', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
}

async function withMockFetch(mock, callback) {
  const originalFetch = globalThis.fetch
  globalThis.fetch = mock
  try {
    return await callback()
  } finally {
    globalThis.fetch = originalFetch
  }
}

test('Cloudflare metrics endpoint requires a Supabase bearer token', async () => {
  let fetchCalled = false
  const response = await withMockFetch(async () => {
    fetchCalled = true
    throw new Error('fetch should not run')
  }, () => onRequestGet({ request: makeRequest(''), env: baseEnvironment }))

  assert.equal(response.status, 401)
  assert.equal(fetchCalled, false)
})

test('Cloudflare metrics endpoint rejects a stale Sydney runtime target before Auth fetch', async () => {
  let fetchCalled = false
  const env = {
    ...baseEnvironment,
    SUPABASE_URL: 'https://xcvxpallbauhpgigyxeh.supabase.co',
  }
  const response = await withMockFetch(async () => {
    fetchCalled = true
    throw new Error('Auth must not be sent to an unapproved Supabase project')
  }, () => onRequestGet({ request: makeRequest(), env }))

  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    state: 'unknown',
    reason: 'supabase_target_mismatch',
  })
  assert.equal(fetchCalled, false)
})

test('a partial VITE pair fails closed and never mixes with complete legacy aliases', async () => {
  let fetchCalled = false
  const env = {
    ...baseEnvironment,
    VITE_SUPABASE_URL: singaporeUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: undefined,
  }
  const response = await withMockFetch(async () => {
    fetchCalled = true
    throw new Error('A partial preferred pair must not fall back or mix sources')
  }, () => onRequestGet({ request: makeRequest(), env }))

  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    state: 'unknown',
    reason: 'supabase_not_configured',
    missingBindings: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
  })
  assert.equal(fetchCalled, false)
})

test('a complete but stale VITE pair fails closed instead of falling back to a correct legacy pair', async () => {
  let fetchCalled = false
  const env = {
    ...baseEnvironment,
    VITE_SUPABASE_URL: 'https://xcvxpallbauhpgigyxeh.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'stale-sydney-publishable-key',
  }
  const response = await withMockFetch(async () => {
    fetchCalled = true
    throw new Error('A stale preferred pair must not fall back silently')
  }, () => onRequestGet({ request: makeRequest(), env }))

  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    state: 'unknown',
    reason: 'supabase_target_mismatch',
  })
  assert.equal(fetchCalled, false)
})

test('a complete VITE pair takes precedence as a unit over stale legacy aliases', async () => {
  let authUrl = ''
  let authApiKey = ''
  const env = {
    ...baseEnvironment,
    SUPABASE_URL: 'https://xcvxpallbauhpgigyxeh.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'stale-sydney-publishable-key',
    VITE_SUPABASE_URL: singaporeUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: 'current-singapore-publishable-key',
  }
  const response = await withMockFetch(async (input, init) => {
    authUrl = String(input)
    authApiKey = new Headers(init.headers).get('apikey') || ''
    return new Response(JSON.stringify({ id: ownerId }), { status: 200 })
  }, () => onRequestGet({
    request: makeRequest(),
    env: { ...env, CLOUDFLARE_API_TOKEN: undefined },
  }))

  assert.equal(response.status, 503)
  assert.equal(authUrl, singaporeUrl + '/auth/v1/user')
  assert.equal(authApiKey, 'current-singapore-publishable-key')
})

test('legacy aliases are used together only when both VITE bindings are absent', async () => {
  let authUrl = ''
  let authApiKey = ''
  const env = {
    ...baseEnvironment,
    VITE_SUPABASE_URL: undefined,
    VITE_SUPABASE_PUBLISHABLE_KEY: undefined,
  }
  const response = await withMockFetch(async (input, init) => {
    authUrl = String(input)
    authApiKey = new Headers(init.headers).get('apikey') || ''
    return new Response(JSON.stringify({ id: ownerId }), { status: 200 })
  }, () => onRequestGet({
    request: makeRequest(),
    env: { ...env, CLOUDFLARE_API_TOKEN: undefined },
  }))

  assert.equal(response.status, 503)
  assert.equal(authUrl, singaporeUrl + '/auth/v1/user')
  assert.equal(authApiKey, 'legacy-singapore-publishable-key')
})

test('Cloudflare metrics endpoint blocks authenticated users other than the configured owner', async () => {
  let cloudflareCalled = false
  const response = await withMockFetch(async (input) => {
    if (String(input).endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'different-user-id' }), { status: 200 })
    }
    cloudflareCalled = true
    throw new Error('Cloudflare must not be called for a non-owner')
  }, () => onRequestGet({ request: makeRequest(), env: baseEnvironment }))

  assert.equal(response.status, 403)
  assert.equal(cloudflareCalled, false)
})

test('Cloudflare metrics endpoint identifies missing Supabase binding names without exposing values', async () => {
  const env = {
    ...baseEnvironment,
    SUPABASE_URL: undefined,
    SUPABASE_PUBLISHABLE_KEY: undefined,
  }
  const response = await withMockFetch(async () => {
    throw new Error('Supabase auth must not run without its configuration')
  }, () => onRequestGet({ request: makeRequest(), env }))

  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    state: 'unknown',
    reason: 'supabase_not_configured',
    missingBindings: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
  })
})

test('Cloudflare metrics endpoint identifies missing Analytics binding names without exposing values', async () => {
  const env = { ...baseEnvironment, CLOUDFLARE_API_TOKEN: undefined }
  const response = await withMockFetch(async (input) => {
    assert.ok(String(input).endsWith('/auth/v1/user'))
    return new Response(JSON.stringify({ id: ownerId }), { status: 200 })
  }, () => onRequestGet({ request: makeRequest(), env }))

  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    state: 'unknown',
    reason: 'cloudflare_not_configured',
    missingBindings: ['CLOUDFLARE_API_TOKEN'],
  })
})

test('Cloudflare metrics endpoint returns an owner-only, narrow 24-hour analytics snapshot', async () => {
  let graphqlRequest
  const response = await withMockFetch(async (input, init) => {
    if (String(input).endsWith('/auth/v1/user')) {
      assert.equal(new Headers(init.headers).get('apikey'), 'legacy-singapore-publishable-key')
      assert.equal(new Headers(init.headers).get('authorization'), 'Bearer valid-supabase-token')
      return new Response(JSON.stringify({ id: ownerId }), { status: 200 })
    }

    assert.equal(String(input), 'https://api.cloudflare.com/client/v4/graphql')
    const headers = new Headers(init.headers)
    assert.equal(headers.get('authorization'), 'Bearer server-only-cloudflare-token')
    graphqlRequest = JSON.parse(init.body)
    return new Response(JSON.stringify({
      data: { viewer: { accounts: [{ workersInvocationsAdaptive: [{
        sum: { requests: 3200, errors: 3, subrequests: 1500 },
        quantiles: { cpuTimeP50: 2.1, cpuTimeP99: 8.4 },
      }] }] } },
      errors: null,
    }), { status: 200 })
  }, () => onRequestGet({ request: makeRequest(), env: baseEnvironment }))

  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.state, 'fresh')
  assert.equal(body.source, 'cloudflare-graphql')
  assert.equal(body.period, 'last-24-hours')
  assert.deepEqual(body.metrics, {
    requests: 3200,
    errors: 3,
    subrequests: 1500,
    cpuP50Ms: 2.1,
    cpuP99Ms: 8.4,
  })
  assert.ok(Date.parse(body.periodStart) < Date.parse(body.periodEnd))
  assert.ok(Date.parse(body.updatedAt))
  assert.equal(JSON.stringify(body).includes('server-only-cloudflare-token'), false)
  assert.equal(graphqlRequest.variables.accountTag, baseEnvironment.CLOUDFLARE_ACCOUNT_ID)
})

test('Cloudflare upstream errors are returned without leaking raw API messages', async () => {
  const response = await withMockFetch(async (input) => {
    if (String(input).endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: ownerId }), { status: 200 })
    }
    return new Response(JSON.stringify({ errors: [{ message: 'sensitive account details' }] }), { status: 200 })
  }, () => onRequestGet({ request: makeRequest(), env: baseEnvironment }))

  assert.equal(response.status, 502)
  const body = await response.json()
  assert.deepEqual(body, { state: 'error', reason: 'cloudflare_upstream_error' })
})
