export type CloudflareAnalyticsMetrics = {
  requests: number
  errors: number
  subrequests: number
  cpuP50Ms: number | null
  cpuP99Ms: number | null
}

export type CloudflareAnalyticsResult =
  | {
      state: 'fresh'
      period: 'last-24-hours'
      updatedAt: string
      metrics: CloudflareAnalyticsMetrics
    }
  | {
      state: 'unknown' | 'error'
      message: string
    }

export function buildWorkersAnalyticsRequest(
  accountTag: string,
  periodStart: string,
  periodEnd: string,
): { query: string; variables: { accountTag: string; datetimeStart: string; datetimeEnd: string } }

export function parseWorkersAnalyticsResponse(payload: unknown): CloudflareAnalyticsMetrics
export function normalizeCloudflareAnalyticsPayload(payload: unknown): CloudflareAnalyticsResult
export function fetchCloudflareAnalytics(
  accessToken: string,
  fetcher?: typeof fetch,
): Promise<CloudflareAnalyticsResult>
