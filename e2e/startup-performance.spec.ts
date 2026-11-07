import { appendFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'

test('records a fresh-tab Home startup performance baseline', async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    locale: 'zh-CN',
    timezoneId: 'Asia/Seoul',
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
    storageState: { cookies: [], origins: [] },
  })

  try {
    const page = await context.newPage()
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    await page.addInitScript(() => {
      const host = window as Window & { __alaxeeLongTasks?: Array<{ startTime: number; duration: number }> }
      host.__alaxeeLongTasks = []
      if ('PerformanceObserver' in window) {
        try {
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              host.__alaxeeLongTasks?.push({ startTime: entry.startTime, duration: entry.duration })
            }
          })
          observer.observe({ type: 'longtask', buffered: true })
        } catch {
          // Long Task API is optional; the rest of the baseline remains useful.
        }
      }
    })

    const navigationStartedAt = Date.now()
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' })
    expect(response?.ok(), 'Home document should load successfully.').toBeTruthy()
    const domContentLoadedAt = Date.now()

    await expect(page.locator('.home-view')).toBeVisible()
    await expect(page.locator('.home-widget').first()).toBeVisible()
    const homeReadyAt = Date.now()

    const metrics = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      const paints = performance.getEntriesByType('paint')
      const scripts = performance.getEntriesByType('resource')
        .filter((entry) => (entry as PerformanceResourceTiming).initiatorType === 'script')
        .map((entry) => {
          const resource = entry as PerformanceResourceTiming
          return {
            name: new URL(resource.name).pathname,
            durationMs: Math.round(resource.duration * 10) / 10,
            transferBytes: resource.transferSize,
            encodedBytes: resource.encodedBodySize,
          }
        })
      const longTasks = (window as Window & {
        __alaxeeLongTasks?: Array<{ startTime: number; duration: number }>
      }).__alaxeeLongTasks || []

      return {
        navigation: navigation ? {
          responseStartMs: Math.round(navigation.responseStart * 10) / 10,
          domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd * 10) / 10,
          loadEventMs: Math.round(navigation.loadEventEnd * 10) / 10,
          transferBytes: navigation.transferSize,
        } : null,
        firstContentfulPaintMs: paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null,
        firstPaintMs: paints.find((entry) => entry.name === 'first-paint')?.startTime ?? null,
        scriptResourceCount: scripts.length,
        scriptTransferBytes: scripts.reduce((total, item) => total + item.transferBytes, 0),
        scriptEncodedBytes: scripts.reduce((total, item) => total + item.encodedBytes, 0),
        scripts,
        longTaskCount: longTasks.length,
        longTaskTotalMs: Math.round(longTasks.reduce((total, item) => total + item.duration, 0) * 10) / 10,
        longTasks: longTasks.map((item) => ({
          startMs: Math.round(item.startTime * 10) / 10,
          durationMs: Math.round(item.duration * 10) / 10,
        })),
      }
    })

    const report = {
      measurement: 'fresh browser context, unauthenticated Home route',
      documentResponseMs: domContentLoadedAt - navigationStartedAt,
      homeWidgetReadyMs: homeReadyAt - navigationStartedAt,
      ...metrics,
      pageErrors,
      note: 'Diagnostic baseline only; no pass/fail performance threshold is imposed until repeatable measurements are collected.',
    }

    const reportJson = JSON.stringify(report, null, 2)

    // Keep the measurements visible even when GitHub Actions artifact storage is unavailable.
    console.log(`[home-startup-performance-baseline] ${JSON.stringify(report)}`)

    const stepSummaryPath = process.env.GITHUB_STEP_SUMMARY
    if (stepSummaryPath) {
      await appendFile(
        stepSummaryPath,
        [
          '## Home startup performance baseline',
          '',
          '```json',
          reportJson,
          '```',
          '',
        ].join('\n'),
        'utf8',
      )
    }

    await testInfo.attach('home-startup-performance-baseline', {
      body: Buffer.from(reportJson),
      contentType: 'application/json',
    })

    expect(pageErrors, 'Home should not produce uncaught browser runtime errors.').toEqual([])
    expect(report.homeWidgetReadyMs, 'Home widget readiness should be measurable.').toBeGreaterThan(0)
  } finally {
    await context.close()
  }
})
