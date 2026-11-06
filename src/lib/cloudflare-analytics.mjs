export const WORKERS_ANALYTICS_PERIOD = 'last-24-hours'

const workersMetricsQuery = `query WorkspaceWorkersMetrics($accountTag: string, $datetimeStart: string, $datetimeEnd: string) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      workersInvocationsAdaptive(
        limit: 1
        filter: {
          datetime_geq: $datetimeStart
          datetime_leq: $datetimeEnd
        }
      ) {
        sum {
          requests
          errors
          subrequests
        }
        quantiles {
          cpuTimeP50
          cpuTimeP99
        }
      }
    }
  }
}`

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function finiteNonNegative(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : fallback
}

function nullableFiniteNonNegative(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

export function buildWorkersAnalyticsRequest(accountTag, periodStart, periodEnd) {
  if (typeof accountTag !== 'string' || !/^[a-f0-9]{32}$/i.test(accountTag)) {
    throw new TypeError('A valid Cloudflare account tag is required.')
  }
  if (Number.isNaN(Date.parse(periodStart)) || Number.isNaN(Date.parse(periodEnd))) {
    throw new TypeError('A valid analytics time range is required.')
  }
  if (Date.parse(periodStart) >= Date.parse(periodEnd)) {
    throw new RangeError('The analytics start time must be earlier than its end time.')
  }

  return {
    query: workersMetricsQuery,
    variables: {
      accountTag,
      datetimeStart: new Date(periodStart).toISOString(),
      datetimeEnd: new Date(periodEnd).toISOString(),
    },
  }
}

/** Convert the Cloudflare GraphQL response into a narrow, display-safe metrics shape. */
export function parseWorkersAnalyticsResponse(payload) {
  if (!isRecord(payload)) throw new TypeError('Cloudflare returned an invalid analytics response.')
  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    throw new Error('Cloudflare rejected the analytics query.')
  }

  const accounts = payload.data?.viewer?.accounts
  const rows = Array.isArray(accounts) ? accounts[0]?.workersInvocationsAdaptive : null
  if (!Array.isArray(rows)) throw new TypeError('Cloudflare analytics data is missing.')

  const first = rows[0]
  const sum = isRecord(first?.sum) ? first.sum : {}
  const quantiles = isRecord(first?.quantiles) ? first.quantiles : {}

  return {
    requests: finiteNonNegative(sum.requests),
    errors: finiteNonNegative(sum.errors),
    subrequests: finiteNonNegative(sum.subrequests),
    cpuP50Ms: nullableFiniteNonNegative(quantiles.cpuTimeP50),
    cpuP99Ms: nullableFiniteNonNegative(quantiles.cpuTimeP99),
  }
}

/** Validate the Pages Function payload before rendering it in the browser. */
export function normalizeCloudflareAnalyticsPayload(payload) {
  if (!isRecord(payload)) return { state: 'error', message: 'Cloudflare 数据格式无效。' }

  if (payload.state === 'unknown') {
    const missingBindings = Array.isArray(payload.missingBindings)
      ? [...new Set(payload.missingBindings.filter((name) => typeof name === 'string' && /^[A-Z0-9_]+$/.test(name)))]
      : []
    const message = missingBindings.length > 0
      ? `服务端缺少配置项：${missingBindings.join('、')}`
      : 'Cloudflare 尚未完成服务端连接配置。'
    return { state: 'unknown', message }
  }
  if (payload.state !== 'fresh' || !isRecord(payload.metrics)) {
    return { state: 'error', message: 'Cloudflare 数据暂时不可用。' }
  }

  const updatedAt = typeof payload.updatedAt === 'string' && !Number.isNaN(Date.parse(payload.updatedAt))
    ? new Date(payload.updatedAt).toISOString()
    : null
  if (!updatedAt) return { state: 'error', message: 'Cloudflare 数据缺少有效更新时间。' }

  const metrics = payload.metrics
  const required = ['requests', 'errors', 'subrequests']
  if (required.some((key) => !Number.isFinite(Number(metrics[key])) || Number(metrics[key]) < 0)) {
    return { state: 'error', message: 'Cloudflare 指标数据无效。' }
  }

  return {
    state: 'fresh',
    period: WORKERS_ANALYTICS_PERIOD,
    updatedAt,
    metrics: {
      requests: finiteNonNegative(metrics.requests),
      errors: finiteNonNegative(metrics.errors),
      subrequests: finiteNonNegative(metrics.subrequests),
      cpuP50Ms: nullableFiniteNonNegative(metrics.cpuP50Ms),
      cpuP99Ms: nullableFiniteNonNegative(metrics.cpuP99Ms),
    },
  }
}

export async function fetchCloudflareAnalytics(accessToken, fetcher = globalThis.fetch) {
  if (typeof accessToken !== 'string' || !accessToken.trim()) {
    return { state: 'error', message: '登录状态已失效，请重新登录。' }
  }

  try {
    const response = await fetcher('/api/cloudflare/metrics', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      cache: 'no-store',
    })
    const payload = await response.json().catch(() => null)
    if (response.status === 503 && payload?.state === 'unknown') {
      return normalizeCloudflareAnalyticsPayload(payload)
    }
    if (!response.ok) return { state: 'error', message: 'Cloudflare 指标读取失败，请稍后重试。' }
    return normalizeCloudflareAnalyticsPayload(payload)
  } catch {
    return { state: 'error', message: '无法连接 Cloudflare 指标服务。' }
  }
}
