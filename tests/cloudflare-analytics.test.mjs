import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildWorkersAnalyticsRequest,
  parseWorkersAnalyticsResponse,
  normalizeCloudflareAnalyticsPayload,
  fetchCloudflareAnalytics,
} from '../src/lib/cloudflare-analytics.mjs'

test('Workers analytics query is scoped to the requested account and UTC period', () => {
  const request = buildWorkersAnalyticsRequest(
    '0123456789abcdef0123456789abcdef',
    '2026-11-01T00:00:00+09:00',
    '2026-11-02T00:00:00+09:00',
  )
  assert.match(request.query, /workersInvocationsAdaptive/)
  assert.match(request.query, /requests[\s\S]*errors[\s\S]*subrequests/)
  assert.equal(request.variables.datetimeStart, '2026-10-31T15:00:00.000Z')
  assert.equal(request.variables.datetimeEnd, '2026-11-01T15:00:00.000Z')
})

test('Workers analytics query rejects malformed account IDs and invalid time ranges', () => {
  assert.throws(() => buildWorkersAnalyticsRequest('bad-id', '2026-11-01', '2026-11-02'), /account tag/)
  assert.throws(() => buildWorkersAnalyticsRequest('0123456789abcdef0123456789abcdef', 'bad', '2026-11-02'), /time range/)
  assert.throws(() => buildWorkersAnalyticsRequest('0123456789abcdef0123456789abcdef', '2026-11-02', '2026-11-01'), /earlier/)
})

test('Cloudflare GraphQL metrics are narrowed to counts and CPU quantiles', () => {
  const result = parseWorkersAnalyticsResponse({
    data: { viewer: { accounts: [{
      workersInvocationsAdaptive: [{
        sum: { requests: 12500, errors: 7, subrequests: 3400 },
        quantiles: { cpuTimeP50: 3.2, cpuTimeP99: 12.5 },
      }],
    }] } },
    errors: null,
  })
  assert.deepEqual(result, {
    requests: 12500,
    errors: 7,
    subrequests: 3400,
    cpuP50Ms: 3.2,
    cpuP99Ms: 12.5,
  })
})

test('empty Workers analytics windows produce zero counts without invented CPU values', () => {
  const result = parseWorkersAnalyticsResponse({
    data: { viewer: { accounts: [{ workersInvocationsAdaptive: [] }] } },
    errors: null,
  })
  assert.deepEqual(result, {
    requests: 0,
    errors: 0,
    subrequests: 0,
    cpuP50Ms: null,
    cpuP99Ms: null,
  })
})

test('GraphQL errors and malformed payloads are rejected', () => {
  assert.throws(() => parseWorkersAnalyticsResponse({ errors: [{ message: 'denied' }] }), /rejected/)
  assert.throws(() => parseWorkersAnalyticsResponse({ data: {} }), /missing/)
})

test('browser payload normalization preserves fresh metrics and rejects invalid timestamps', () => {
  const payload = {
    state: 'fresh',
    updatedAt: '2026-11-01T00:00:00.000Z',
    metrics: { requests: 12, errors: 1, subrequests: 5, cpuP50Ms: 2, cpuP99Ms: null },
  }
  assert.deepEqual(normalizeCloudflareAnalyticsPayload(payload), {
    state: 'fresh',
    period: 'last-24-hours',
    updatedAt: '2026-11-01T00:00:00.000Z',
    metrics: { requests: 12, errors: 1, subrequests: 5, cpuP50Ms: 2, cpuP99Ms: null },
  })
  assert.equal(normalizeCloudflareAnalyticsPayload({ ...payload, updatedAt: 'bad' }).state, 'error')
})

test('browser fetch sends the Supabase bearer token and handles an unconfigured server', async () => {
  let request
  const result = await fetchCloudflareAnalytics('supabase-access-token', async (url, options) => {
    request = { url, options }
    return new Response(JSON.stringify({
      state: 'unknown',
      reason: 'cloudflare_not_configured',
      missingBindings: ['CLOUDFLARE_API_TOKEN'],
    }), {
      status: 503, headers: { 'content-type': 'application/json' },
    })
  })
  assert.equal(request.url, '/api/cloudflare/metrics')
  assert.equal(request.options.headers.Authorization, 'Bearer supabase-access-token')
  assert.equal(request.options.cache, 'no-store')
  assert.deepEqual(result, { state: 'unknown', message: '服务端缺少配置项：CLOUDFLARE_API_TOKEN' })
})

test('browser fetch returns an error without leaking upstream messages', async () => {
  const result = await fetchCloudflareAnalytics('token', async () => new Response(
    JSON.stringify({ errors: [{ message: 'sensitive upstream details' }] }),
    { status: 502, headers: { 'content-type': 'application/json' } },
  ))
  assert.deepEqual(result, { state: 'error', message: 'Cloudflare 指标读取失败，请稍后重试。' })
})
