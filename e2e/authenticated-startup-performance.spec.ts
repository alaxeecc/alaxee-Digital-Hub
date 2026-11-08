import { test, expect, type Request } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const authFile = path.resolve('playwright/.auth/qa-startup-user.json')
const sampleCount = 3
const allowedWidgetIds = new Set(['hero', 'weather', 'search', 'bookmarks', 'workspace'])

type RequestSample = {
  category: string
  resourceType: string
  startMs: number
  durationMs: number
  status: number | null
  transferBytes: number | null
}

function classifyRequest(rawUrl: string): string {
  const url = new URL(rawUrl)
  const pathname = url.pathname.toLowerCase()

  if (url.hostname.endsWith('.supabase.co')) {
    if (pathname.includes('/storage/v1/object/sign/')) {
      if (pathname.includes('/avatars/')) return 'storage_avatar'
      if (pathname.includes('/wallpapers/')) return 'storage_wallpaper'
      return 'storage_signed_other'
    }
    if (pathname.includes('/rest/v1/user_settings')) return 'supabase_user_settings'
    if (pathname.includes('/rest/v1/profiles')) return 'supabase_profiles'
    if (pathname.includes('/rest/v1/bookmarks')) return 'supabase_bookmarks'
    if (pathname.includes('/rest/v1/todos')) return 'supabase_todos'
    if (pathname.includes('/rest/v1/notes')) return 'supabase_notes'
    if (pathname.includes('/auth/v1/')) return 'supabase_auth'
    return 'supabase_other'
  }

  if (url.origin === new URL(process.env.PLAYWRIGHT_BASE_URL!).origin) {
    if (/\.(js|mjs)$/.test(pathname)) return 'app_script'
    if (/\.css$/.test(pathname)) return 'app_stylesheet'
    if (/\.(woff2?|ttf|otf)$/.test(pathname)) return 'app_font'
    if (/\.(avif|webp|png|jpe?g|gif|svg)$/.test(pathname)) return 'app_image'
    return 'app_other'
  }

  return 'third_party'
}

async function waitForHomeReadiness(page: import('@playwright/test').Page) {
  await expect(page.locator('.home-view')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '搜索网页或输入网址' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: '搜索网页或输入网址' })).toBeEnabled()
  await expect(page.locator('.account-menu-wrap')).toBeVisible()
  await expect(page.locator('.home-widget .widget-host').first()).toBeVisible()
}

async function collectMilestones(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const round = (value: number | null) => value === null ? null : Math.round(value * 10) / 10
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    const paints = performance.getEntriesByType('paint')
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    const observers = (window as Window & {
      __alaxeeStartupMetrics?: {
        lcp: number | null
        cls: number
        longTasks: number
      }
    }).__alaxeeStartupMetrics
    const widgetNodes = [...document.querySelectorAll<HTMLElement>('.home-widget')]
    const widgets = widgetNodes.map((node) => {
      const classes = [...node.classList]
      const idClass = classes.find((value) => value.startsWith('widget-'))
      const id = idClass?.slice('widget-'.length) ?? 'unknown'
      return {
        id: ['hero', 'weather', 'search', 'bookmarks', 'workspace'].includes(id) ? id : 'other',
        hostVisible: Boolean(node.querySelector('.widget-host')),
        loading: Boolean(node.querySelector('.widget-host-loading, .widget-loading')),
      }
    })
    const avatar = document.querySelector<HTMLImageElement>('.account-avatar-image')
    const wallpaper = getComputedStyle(document.documentElement).getPropertyValue('--wallpaper-image').trim()
    const resourceTotals = {
      count: entries.length,
      transferBytes: entries.reduce((sum, entry) => sum + entry.transferSize, 0),
      encodedBytes: entries.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
    }

    return {
      navigation: nav ? {
        responseStartMs: round(nav.responseStart),
        domContentLoadedMs: round(nav.domContentLoadedEventEnd),
        loadEventMs: round(nav.loadEventEnd),
      } : null,
      firstPaintMs: round(paints.find((entry) => entry.name === 'first-paint')?.startTime ?? null),
      firstContentfulPaintMs: round(paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null),
      largestContentfulPaintMs: round(observers?.lcp ?? null),
      cumulativeLayoutShift: round(observers?.cls ?? 0),
      longTaskCount: observers?.longTasks ?? 0,
      searchReady: Boolean(document.querySelector<HTMLInputElement>('input[aria-label="搜索网页或输入网址"]')?.offsetParent),
      accountReady: Boolean(document.querySelector('.account-menu-wrap')),
      avatar: avatar ? {
        state: avatar.complete && avatar.naturalWidth > 0 ? 'loaded' : 'pending',
        width: avatar.naturalWidth || null,
        height: avatar.naturalHeight || null,
      } : { state: 'not_configured' },
      wallpaper: wallpaper && wallpaper !== 'none' ? 'configured' : 'not_configured_or_fallback',
      widgets,
      resourceTotals,
    }
  })
}

function summarizeRequests(samples: RequestSample[]) {
  const categories = [...new Set(samples.map((sample) => sample.category))]
  return Object.fromEntries(categories.sort().map((category) => {
    const rows = samples.filter((sample) => sample.category === category)
    const durations = rows.map((row) => row.durationMs).sort((a, b) => a - b)
    return [category, {
      count: rows.length,
      failed: rows.filter((row) => row.status === null || row.status >= 400).length,
      medianDurationMs: durations.length ? Math.round(durations[Math.floor((durations.length - 1) / 2)] * 10) / 10 : null,
      maxDurationMs: durations.length ? Math.round(durations[durations.length - 1] * 10) / 10 : null,
      transferBytes: rows.reduce((sum, row) => sum + (row.transferBytes ?? 0), 0),
    }]
  }))
}

test('records privacy-safe authenticated Home cold and warm loading milestones', async ({ browser }, testInfo) => {
  expect(process.env.QA_EXPECTED_SUPABASE_PROJECT_REF, 'The isolated Supabase project ref must be explicitly verified before running this diagnostic.').toMatch(/^[a-z0-9]{20}$/)
  expect(process.env.PLAYWRIGHT_BASE_URL, 'Use an immutable Cloudflare Preview URL, not a production or branch alias URL.').toMatch(/^https:\/\/[a-z0-9-]+\.alaxee-start\.pages\.dev$/)

  const samples: Array<Record<string, unknown>> = []

  for (let trial = 1; trial <= sampleCount; trial += 1) {
    const context = await browser.newContext({
      storageState: authFile,
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Seoul',
    })
    const page = await context.newPage()
    let navigationEpoch = 0
    const requestStarts = new Map<Request, { category: string; resourceType: string; startMs: number }>()
    const requestSamples: RequestSample[] = []

    await context.addInitScript(() => {
      const metrics = { lcp: null as number | null, cls: 0, longTasks: 0 }
      ;(window as Window & { __alaxeeStartupMetrics?: typeof metrics }).__alaxeeStartupMetrics = metrics
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) metrics.lcp = entry.startTime
        }).observe({ type: 'largest-contentful-paint', buffered: true })
      } catch {}
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as PerformanceEntry[]) {
            const value = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean }
            if (!value.hadRecentInput) metrics.cls += value.value ?? 0
          }
        }).observe({ type: 'layout-shift', buffered: true })
      } catch {}
      try {
        new PerformanceObserver((list) => {
          metrics.longTasks += list.getEntries().length
        }).observe({ type: 'longtask', buffered: true })
      } catch {}
    })

    const attachRequestListeners = () => {
      page.on('request', (request) => {
        let category = 'unknown'
        try { category = classifyRequest(request.url()) } catch {}
        const timing = request.timing()
        requestStarts.set(request, {
          category,
          resourceType: request.resourceType(),
          startMs: navigationEpoch ? Math.max(0, timing.startTime - navigationEpoch) : 0,
        })
      })
      page.on('requestfinished', async (request) => {
        const started = requestStarts.get(request)
        if (!started) return
        const timing = request.timing()
        const response = await request.response()
        const headers = response ? await response.allHeaders() : {}
        requestSamples.push({
          category: started.category,
          resourceType: started.resourceType,
          startMs: started.startMs,
          durationMs: Math.max(0, timing.responseEnd - timing.startTime),
          status: response?.status() ?? null,
          transferBytes: Number(headers['content-length']) || null,
        })
        requestStarts.delete(request)
      })
      page.on('requestfailed', (request) => {
        const started = requestStarts.get(request)
        if (!started) return
        requestSamples.push({
          category: started.category,
          resourceType: started.resourceType,
          startMs: started.startMs,
          durationMs: 0,
          status: null,
          transferBytes: null,
        })
        requestStarts.delete(request)
      })
    }

    try {
      attachRequestListeners()
      navigationEpoch = Date.now()
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await waitForHomeReadiness(page)
      const coldReadyAt = Date.now() - navigationEpoch
      const coldMilestones = await collectMilestones(page)
      const coldRequests = [...requestSamples]
      requestSamples.length = 0

      navigationEpoch = Date.now()
      await page.reload({ waitUntil: 'domcontentloaded' })
      await waitForHomeReadiness(page)
      const warmReadyAt = Date.now() - navigationEpoch
      const warmMilestones = await collectMilestones(page)

      samples.push({
        trial,
        cold: {
          homeReadyMs: coldReadyAt,
          milestones: coldMilestones,
          requests: summarizeRequests(coldRequests),
        },
        warm: {
          homeReadyMs: warmReadyAt,
          milestones: warmMilestones,
          requests: summarizeRequests(requestSamples),
        },
      })
    } finally {
      await context.close()
    }
  }

  const report = {
    schemaVersion: 1,
    measurement: 'dedicated QA account; three isolated authenticated browser contexts; each context measured once cold and once after same-context reload',
    browserVersion: browser.version(),
    previewOrigin: new URL(process.env.PLAYWRIGHT_BASE_URL!).origin,
    expectedSupabaseProjectRef: process.env.QA_EXPECTED_SUPABASE_PROJECT_REF,
    trialCount: samples.length,
    privacy: {
      rawUrlsStored: false,
      queryStringsStored: false,
      credentialsOrHeadersStored: false,
      requestBodiesStored: false,
      screenshotsTracesAndVideos: false,
      privateContentStored: false,
    },
    samples,
  }

  const reportJson = JSON.stringify(report, null, 2)
  const outputPath = path.resolve('test-results/authenticated-startup-diagnostic.json')
  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, reportJson, 'utf8')
  await testInfo.attach('authenticated-startup-diagnostic', {
    body: Buffer.from(reportJson),
    contentType: 'application/json',
  })

  expect(samples).toHaveLength(sampleCount)
  expect(samples.every((sample) => Number(sample.cold && (sample.cold as { homeReadyMs: number }).homeReadyMs) > 0)).toBe(true)
})
