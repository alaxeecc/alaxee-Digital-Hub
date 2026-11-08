import { test, expect, type Page, type Request } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const authFile = path.resolve('playwright/.auth/qa-user.json')
const expectedCategories = [
  'supabase_user_settings',
  'supabase_bookmarks',
  'supabase_todos',
  'supabase_notes',
] as const
const sampleCount = 5

type WidgetMetric = { hostMs: number | null; readyMs: number | null; errorMs: number | null }
type StartupMetrics = {
  homeShellVisibleMs: number | null
  savedLayoutAppliedMs: number | null
  searchVisibleMs: number | null
  searchInteractiveMs: number | null
  accountMenuVisibleMs: number | null
  criticalReadyMs: number | null
  allWidgetsReadyMs: number | null
  avatarLoadedMs: number | null
  wallpaperAppliedMs: number | null
  widgets: Record<string, WidgetMetric>
  lcpMs: number | null
  cls: number
  longTaskCount: number
  longAnimationFrameCount: number
}
type RequestSample = { category: string; durationMs: number | null; status: number | null }
type Capture = {
  records: RequestSample[]
  inFlight: Map<Request, string>
}

function round(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Math.round(value * 10) / 10
}

function classifyRequest(rawUrl: string, previewOrigin: string): string {
  try {
    const url = new URL(rawUrl)
    const pathname = url.pathname.toLowerCase()

    if (url.hostname.endsWith('.supabase.co')) {
      if (pathname.includes('/storage/v1/object/sign/')) {
        if (pathname.includes('avatars')) return 'storage_avatar'
        if (pathname.includes('wallpapers')) return 'storage_wallpaper'
        return 'storage_signed_other'
      }
      if (pathname.includes('/rest/v1/user_settings')) return 'supabase_user_settings'
      if (pathname.includes('/rest/v1/profiles')) return 'supabase_profiles'
      if (pathname.includes('/rest/v1/bookmarks')) return 'supabase_bookmarks'
      if (pathname.includes('/rest/v1/todos')) return 'supabase_todos'
      if (pathname.includes('/rest/v1/notes')) return 'supabase_notes'
      if (pathname.includes('/auth/v1/')) return 'supabase_auth'
      if (pathname.includes('/rest/v1/')) return 'supabase_rest_other'
      return 'supabase_other'
    }

    if (url.origin === previewOrigin) {
      if (/\.(js|mjs)$/.test(pathname)) return 'app_script'
      if (/\.css$/.test(pathname)) return 'app_stylesheet'
      if (/\.(woff2?|ttf|otf)$/.test(pathname)) return 'app_font'
      if (/\.(avif|webp|png|jpe?g|gif|svg)$/.test(pathname)) return 'app_image'
      return 'app_other'
    }
    return 'third_party'
  } catch {
    return 'unknown'
  }
}

function summarizeRequests(samples: RequestSample[]) {
  const categories = [...new Set(samples.map((sample) => sample.category))].sort()
  return Object.fromEntries(categories.map((category) => {
    const rows = samples.filter((sample) => sample.category === category)
    const durations = rows
      .map((row) => row.durationMs)
      .filter((value): value is number => value !== null)
      .sort((a, b) => a - b)
    const median = durations.length
      ? durations[Math.floor((durations.length - 1) / 2)]
      : null
    return [category, {
      count: rows.length,
      failed: rows.filter((row) => row.status === null || row.status >= 400).length,
      medianDurationMs: round(median),
      maxDurationMs: round(durations.length ? durations[durations.length - 1] : null),
    }]
  }))
}

function summarizeValues(values: Array<number | null>) {
  const sorted = values
    .filter((value): value is number => value !== null && Number.isFinite(value))
    .sort((a, b) => a - b)
  if (!sorted.length) return { count: 0, medianMs: null, p75Ms: null, maxMs: null }
  return {
    count: sorted.length,
    medianMs: round(sorted[Math.floor((sorted.length - 1) / 2)]),
    p75Ms: round(sorted[Math.ceil(sorted.length * 0.75) - 1]),
    maxMs: round(sorted[sorted.length - 1]),
  }
}

async function installStartupObservers(page: Page) {
  await page.addInitScript(() => {
    const widgetIds = ['hero', 'weather', 'search', 'bookmarks', 'workspace']
    const metrics: StartupMetrics = {
      homeShellVisibleMs: null,
      savedLayoutAppliedMs: null,
      searchVisibleMs: null,
      searchInteractiveMs: null,
      accountMenuVisibleMs: null,
      criticalReadyMs: null,
      allWidgetsReadyMs: null,
      avatarLoadedMs: null,
      wallpaperAppliedMs: null,
      widgets: {},
      lcpMs: null,
      cls: 0,
      longTaskCount: 0,
      longAnimationFrameCount: 0,
    }
    const target = window as Window & { __alaxeeStartupMetrics?: StartupMetrics }
    target.__alaxeeStartupMetrics = metrics
    const mark = (key: keyof Omit<StartupMetrics, 'widgets' | 'cls' | 'longTaskCount' | 'longAnimationFrameCount'>) => {
      if (metrics[key] === null) metrics[key] = Math.round(performance.now() * 10) / 10
    }
    const isVisible = (element: Element | null) => Boolean(element && element.getClientRects().length > 0)

    const scan = () => {
      const home = document.querySelector('.home-view')
      const layout = document.querySelector('.home-layout-grid:not(.home-layout-loading)')
      const search = document.querySelector<HTMLInputElement>('input[aria-label="搜索网页或输入网址"]')
      const account = document.querySelector('.account-menu-wrap')
      const visibleWidgets = [...document.querySelectorAll<HTMLElement>('.home-layout-grid:not(.home-layout-loading) .home-widget')]

      if (isVisible(home)) mark('homeShellVisibleMs')
      if (isVisible(layout)) mark('savedLayoutAppliedMs')
      if (isVisible(search)) mark('searchVisibleMs')
      if (isVisible(search) && search && !search.disabled) mark('searchInteractiveMs')
      if (isVisible(account)) mark('accountMenuVisibleMs')

      for (const node of visibleWidgets) {
        const id = [...node.classList]
          .find((value) => value.startsWith('widget-') && widgetIds.includes(value.slice('widget-'.length)))
          ?.slice('widget-'.length)
        if (!id) continue
        const metric = metrics.widgets[id] ?? { hostMs: null, readyMs: null, errorMs: null }
        const host = node.querySelector('.widget-host')
        const loading = node.querySelector('.widget-host-loading, .widget-loading')
        const error = node.querySelector('.widget-host-error')
        if (host && metric.hostMs === null) metric.hostMs = Math.round(performance.now() * 10) / 10
        if (host && !loading && !error && metric.readyMs === null) metric.readyMs = Math.round(performance.now() * 10) / 10
        if (error && metric.errorMs === null) metric.errorMs = Math.round(performance.now() * 10) / 10
        metrics.widgets[id] = metric
      }

      const firstWidgetHost = visibleWidgets[0]?.querySelector('.widget-host') ?? null
      if (isVisible(home) && isVisible(search) && search && !search.disabled &&
          isVisible(account) && isVisible(firstWidgetHost)) {
        mark('criticalReadyMs')
      }
      if (visibleWidgets.length > 0 && visibleWidgets.every((node) => {
        const host = node.querySelector('.widget-host')
        return Boolean(host && !node.querySelector('.widget-host-loading, .widget-loading, .widget-host-error'))
      })) {
        mark('allWidgetsReadyMs')
      }

      const avatar = document.querySelector<HTMLImageElement>('.account-avatar-image')
      if (avatar && avatar.complete && avatar.naturalWidth > 0) mark('avatarLoadedMs')
      const wallpaper = getComputedStyle(document.documentElement).getPropertyValue('--wallpaper-image').trim()
      if (wallpaper && wallpaper !== 'none') mark('wallpaperAppliedMs')
    }

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) metrics.lcpMs = entry.startTime
      }).observe({ type: 'largest-contentful-paint', buffered: true })
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean }
          if (!shift.hadRecentInput) metrics.cls += shift.value ?? 0
        }
      }).observe({ type: 'layout-shift', buffered: true })
    } catch {}
    try {
      new PerformanceObserver((list) => {
        metrics.longTaskCount += list.getEntries().length
      }).observe({ type: 'longtask', buffered: true })
    } catch {}
    try {
      new PerformanceObserver((list) => {
        metrics.longAnimationFrameCount += list.getEntries().length
      }).observe({ entryTypes: ['long-animation-frame'] })
    } catch {}

    new MutationObserver(scan).observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'src', 'disabled'],
    })
    document.addEventListener('load', scan, true)
    scan()
  })
}

async function measureNavigation(
  page: Page,
  phase: 'fresh_context' | 'same_context_reload',
  previewOrigin: string,
) {
  const capture: Capture = { records: [], inFlight: new Map() }
  const onRequest = (request: Request) => {
    capture.inFlight.set(request, classifyRequest(request.url(), previewOrigin))
  }
  const onRequestFinished = (request: Request) => {
    const category = capture.inFlight.get(request)
    if (!category) return
    void (async () => {
      let status: number | null = null
      try {
        status = (await request.response())?.status() ?? null
      } catch {}
      const timing = request.timing()
      const duration = Number.isFinite(timing.responseEnd) && timing.responseEnd >= timing.startTime
        ? timing.responseEnd - timing.startTime
        : null
      capture.records.push({ category, durationMs: round(duration), status })
      capture.inFlight.delete(request)
    })()
  }
  const onRequestFailed = (request: Request) => {
    const category = capture.inFlight.get(request)
    if (!category) return
    capture.records.push({ category, durationMs: null, status: null })
    capture.inFlight.delete(request)
  }

  page.on('request', onRequest)
  page.on('requestfinished', onRequestFinished)
  page.on('requestfailed', onRequestFailed)
  const startedAt = Date.now()
  try {
    if (phase === 'fresh_context') {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
    } else {
      await page.reload({ waitUntil: 'domcontentloaded' })
    }

    await expect(page.locator('.home-view')).toBeVisible({ timeout: 20_000 })
    const search = page.locator('input[aria-label="搜索网页或输入网址"]')
    await expect(search).toBeVisible({ timeout: 20_000 })
    await expect(search).toBeEnabled({ timeout: 20_000 })
    await expect(page.locator('.account-menu-wrap')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.home-layout-grid:not(.home-layout-loading) .home-widget .widget-host').first())
      .toBeVisible({ timeout: 20_000 })

    const required = new Set<string>(expectedCategories)
    const deadline = Date.now() + 8_000
    let requestsSettled = false
    while (Date.now() < deadline) {
      const seen = new Set([
        ...capture.records.map((item) => item.category),
        ...capture.inFlight.values(),
      ])
      const pendingRequired = [...capture.inFlight.values()].some((category) => required.has(category))
      if ([...required].every((category) => seen.has(category)) && !pendingRequired) {
        requestsSettled = true
        break
      }
      await page.waitForTimeout(100)
    }

    await page.waitForTimeout(150)
    const browserMetrics = await page.evaluate(() => {
      const value = (window as Window & { __alaxeeStartupMetrics?: StartupMetrics }).__alaxeeStartupMetrics
      const roundValue = (entry: number | null | undefined) => entry == null ? null : Math.round(entry * 10) / 10
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      const paints = performance.getEntriesByType('paint')
      const resourceEntries = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
      return {
        homeShellVisibleMs: roundValue(value?.homeShellVisibleMs),
        savedLayoutAppliedMs: roundValue(value?.savedLayoutAppliedMs),
        searchVisibleMs: roundValue(value?.searchVisibleMs),
        searchInteractiveMs: roundValue(value?.searchInteractiveMs),
        accountMenuVisibleMs: roundValue(value?.accountMenuVisibleMs),
        criticalReadyMs: roundValue(value?.criticalReadyMs),
        allWidgetsReadyMs: roundValue(value?.allWidgetsReadyMs),
        avatarLoadedMs: roundValue(value?.avatarLoadedMs),
        wallpaperAppliedMs: roundValue(value?.wallpaperAppliedMs),
        widgets: value?.widgets ?? {},
        firstPaintMs: roundValue(paints.find((entry) => entry.name === 'first-paint')?.startTime),
        firstContentfulPaintMs: roundValue(paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime),
        lcpMs: roundValue(value?.lcpMs),
        cls: roundValue(value?.cls ?? 0),
        longTaskCount: value?.longTaskCount ?? 0,
        longAnimationFrameCount: value?.longAnimationFrameCount ?? 0,
        resources: {
          count: resourceEntries.length,
          transferBytes: resourceEntries.reduce((sum, entry) => sum + entry.transferSize, 0),
          encodedBytes: resourceEntries.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        },
      }
    })

    return {
      phase,
      criticalReadyWallMs: Date.now() - startedAt,
      requestsSettled,
      browser: browserMetrics,
      requests: summarizeRequests(capture.records),
    }
  } finally {
    page.off('request', onRequest)
    page.off('requestfinished', onRequestFinished)
    page.off('requestfailed', onRequestFailed)
  }
}

test('records five authenticated Home fresh-context and warm-reload startup pairs', async ({ browser }, testInfo) => {
  test.setTimeout(300_000)
  const expectedProjectRef = process.env.QA_EXPECTED_SUPABASE_PROJECT_REF
  const baseUrl = process.env.PLAYWRIGHT_BASE_URL
  expect(expectedProjectRef, 'The Singapore QA project ref must be set explicitly.').toBe('kystcwxlqqzgjbdhdmap')
  expect(baseUrl, 'Use the exact runner-local Preview, not a public or Production URL.').toBe('http://127.0.0.1:4173')

  const previewOrigin = new URL(baseUrl).origin
  const samples: Array<{
    trial: number
    freshContext: Awaited<ReturnType<typeof measureNavigation>>
    sameContextReload: Awaited<ReturnType<typeof measureNavigation>>
  }> = []
  let unexpectedSupabaseHost = false
  let expectedSupabaseHostSeen = false

  for (let trial = 1; trial <= sampleCount; trial += 1) {
    const context = await browser.newContext({
      storageState: authFile,
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Seoul',
      colorScheme: 'dark',
    })
    const page = await context.newPage()
    await installStartupObservers(page)
    await page.route('**/*', async (route) => {
      let url: URL
      try {
        url = new URL(route.request().url())
      } catch {
        await route.abort()
        return
      }
      const isSupabaseApi = /^\/(auth|rest|storage)\/v1\//.test(url.pathname)
      if (isSupabaseApi) {
        const projectRef = url.hostname.endsWith('.supabase.co')
          ? url.hostname.slice(0, -'.supabase.co'.length)
          : ''
        if (projectRef !== expectedProjectRef) {
          unexpectedSupabaseHost = true
          await route.abort()
          return
        }
        expectedSupabaseHostSeen = true
      }
      await route.continue()
    })

    try {
      const fresh = await measureNavigation(page, 'fresh_context', previewOrigin)
      const warm = await measureNavigation(page, 'same_context_reload', previewOrigin)
      samples.push({ trial, freshContext: fresh, sameContextReload: warm })
    } finally {
      await context.close()
    }
  }

  expect(unexpectedSupabaseHost, 'A request targeted an unapproved Supabase host; no such request was allowed through.').toBe(false)
  expect(expectedSupabaseHostSeen, 'No request to the explicitly approved Singapore QA host was observed.').toBe(true)
  expect(samples).toHaveLength(sampleCount)
  expect(samples.every((sample) => Number(sample.freshContext.browser.criticalReadyMs) > 0)).toBe(true)
  expect(samples.every((sample) => Number(sample.sameContextReload.browser.criticalReadyMs) > 0)).toBe(true)

  const metricKeys: Array<keyof StartupMetrics> = [
    'homeShellVisibleMs',
    'savedLayoutAppliedMs',
    'searchInteractiveMs',
    'accountMenuVisibleMs',
    'criticalReadyMs',
    'allWidgetsReadyMs',
    'avatarLoadedMs',
    'wallpaperAppliedMs',
    'lcpMs',
  ]
  const aggregate = (phase: 'freshContext' | 'sameContextReload') => Object.fromEntries(
    metricKeys.map((key) => [
      key,
      summarizeValues(samples.map((sample) => {
        const value = sample[phase].browser[key]
        return typeof value === 'number' ? value : null
      })),
    ]),
  )
  const report = {
    schemaVersion: 2,
    measurement: 'five isolated authenticated browser contexts; first navigation compared with same-context reload at 1440x900',
    previewOrigin,
    expectedSupabaseProjectRef: expectedProjectRef,
    trialCount: samples.length,
    privacy: {
      rawUrlsStored: false,
      queryStringsStored: false,
      headersOrCredentialsStored: false,
      requestBodiesOrResponsesStored: false,
      cookiesOrStorageStateStored: false,
      privateContentStored: false,
    },
    aggregate: {
      freshContext: aggregate('freshContext'),
      sameContextReload: aggregate('sameContextReload'),
    },
    samples,
  }
  const reportJson = JSON.stringify(report, null, 2)
  const outputPath = path.resolve('test-results/authenticated-home-startup-baseline.json')
  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, reportJson, 'utf8')
  await testInfo.attach('authenticated-home-startup-baseline', {
    body: Buffer.from(reportJson),
    contentType: 'application/json',
  })

  console.info('[qa-home-startup-baseline]', JSON.stringify({
    previewOrigin,
    projectRef: expectedProjectRef,
    trialCount: samples.length,
    freshContext: report.aggregate.freshContext,
    sameContextReload: report.aggregate.sameContextReload,
    unexpectedSupabaseHost: unexpectedSupabaseHost,
    expectedSupabaseHostSeen: expectedSupabaseHostSeen,
    privacy: report.privacy,
  }))
})
