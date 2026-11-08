import { appendFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'

const SAMPLE_COUNT = 5
const FRAME_WINDOW_MS = 600
const FRAME_SEGMENTS = [
  'auroraIdle',
  'auroraToWallpaper',
  'wallpaperToWallpaper',
  'wallpaperToAurora',
] as const

type FrameSegment = typeof FRAME_SEGMENTS[number]
type LongTaskSample = { startTime: number; duration: number }
type StartupSample = {
  trial: number
  documentResponseWaitMs: number
  homeWidgetReadyMs: number
  navigation: {
    responseStartMs: number
    domContentLoadedMs: number
    loadEventMs: number
    transferBytes: number
  } | null
  firstPaintMs: number | null
  firstContentfulPaintMs: number | null
  scriptResourceCount: number
  scriptTransferBytes: number
  scriptEncodedBytes: number
  longTaskCount: number
  longTaskTotalMs: number
  wallpaperDecodeMs: number
  frameIntervals: Record<FrameSegment, number[]>
  pageErrors: string[]
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

function percentile(values: number[], fraction: number): number | null {
  if (!values.length) return null
  const ordered = [...values].sort((left, right) => left - right)
  const position = (ordered.length - 1) * fraction
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  if (lower === upper) return round(ordered[lower])
  const weight = position - lower
  return round(ordered[lower] + (ordered[upper] - ordered[lower]) * weight)
}

function summarize(values: number[]) {
  if (!values.length) {
    return { sampleCount: 0, median: null, p75: null, p95: null, min: null, max: null }
  }
  const ordered = [...values].sort((left, right) => left - right)
  return {
    sampleCount: values.length,
    median: percentile(values, 0.5),
    p75: percentile(values, 0.75),
    p95: percentile(values, 0.95),
    min: round(ordered[0]),
    max: round(ordered[ordered.length - 1]),
  }
}

function summarizeFrames(values: number[]) {
  return {
    ...summarize(values),
    over16_7ms: values.filter((value) => value > 16.7).length,
    over33_3ms: values.filter((value) => value > 33.3).length,
  }
}

test('records repeatable Home startup and wallpaper-switch frame-time baselines', async ({ browser }, testInfo) => {
  test.setTimeout(60_000)
  const samples: StartupSample[] = []
  const selectors = [
    '.home-widget.widget-hero .hero-card',
    '.home-widget.widget-weather .weather-card',
    '.home-widget.widget-search .search-panel',
    '.home-widget.widget-bookmarks .shortcut-widget',
    '.home-widget.widget-workspace .workspace-teaser',
  ]

  for (let trial = 1; trial <= SAMPLE_COUNT; trial += 1) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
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
        const host = window as Window & {
          __alaxeeLongTasks?: Array<{ startTime: number; duration: number }>
        }
        host.__alaxeeLongTasks = []
        if ('PerformanceObserver' in window) {
          try {
            const observer = new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                host.__alaxeeLongTasks?.push({
                  startTime: entry.startTime,
                  duration: entry.duration,
                })
              }
            })
            observer.observe({ type: 'longtask', buffered: true })
          } catch {
            // Long Task API is optional; frame and navigation samples still apply.
          }
        }
      })

      const navigationStartedAt = Date.now()
      const response = await page.goto('/', { waitUntil: 'domcontentloaded' })
      expect(response?.ok(), `Home document should load successfully (trial ${trial}).`).toBeTruthy()
      const domContentLoadedAt = Date.now()

      await expect(page.locator('.home-view')).toBeVisible()
      for (const selector of selectors) {
        await expect(page.locator(selector), `Home widget should be ready: ${selector}`).toBeVisible()
      }
      const homeReadyAt = Date.now()

      const visualMetrics = await page.evaluate(async (frameWindowMs) => {
        const round = (value: number) => Math.round(value * 10) / 10
        type FrameSegmentName =
          | 'auroraIdle'
          | 'auroraToWallpaper'
          | 'wallpaperToWallpaper'
          | 'wallpaperToAurora'

        const createWallpaperDataUrl = (variant: number) => {
          const canvas = document.createElement('canvas')
          canvas.width = 1920
          canvas.height = 1080
          const context = canvas.getContext('2d')
          if (!context) throw new Error('Canvas 2D is unavailable for the wallpaper performance fixture.')

          const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
          if (variant === 1) {
            gradient.addColorStop(0, '#101b3b')
            gradient.addColorStop(0.52, '#28536a')
            gradient.addColorStop(1, '#241e48')
          } else {
            gradient.addColorStop(0, '#321c46')
            gradient.addColorStop(0.5, '#60405c')
            gradient.addColorStop(1, '#153b55')
          }
          context.fillStyle = gradient
          context.fillRect(0, 0, canvas.width, canvas.height)

          for (let index = 0; index < 48; index += 1) {
            const x = (index * 379 + variant * 173) % canvas.width
            const y = (index * 197 + variant * 281) % canvas.height
            const radius = 18 + ((index * 13) % 74)
            context.beginPath()
            context.arc(x, y, radius, 0, Math.PI * 2)
            context.fillStyle = `rgba(190, 216, 255, ${0.025 + (index % 5) * 0.012})`
            context.fill()
          }
          return canvas.toDataURL('image/webp', 0.82)
        }

        const wallpaperUrls = [createWallpaperDataUrl(1), createWallpaperDataUrl(2)]
        const decodeStartedAt = performance.now()
        await Promise.all(wallpaperUrls.map(async (url) => {
          const image = new Image()
          image.decoding = 'async'
          image.src = url
          await image.decode()
        }))
        const wallpaperDecodeMs = round(performance.now() - decodeStartedAt)

        const applyWallpaper = (url: string | null) => {
          const root = document.documentElement
          root.dataset.visualPreset = 'nebula'
          root.dataset.motion = 'full'
          root.dataset.wallpaper = url ? 'true' : 'false'
          root.style.setProperty('--wallpaper-image', url ? `url("${url}")` : 'none')
          root.style.setProperty('--wallpaper-overlay', '0.42')
          root.style.setProperty('--wallpaper-blur', '2px')
        }

        const sampleFrames = (durationMs: number, change?: () => void) => new Promise<number[]>((resolve) => {
          const intervals: number[] = []
          let startedAt: number | null = null
          let previousFrameAt: number | null = null
          const tick = (timestamp: number) => {
            if (startedAt === null) {
              startedAt = timestamp
              previousFrameAt = timestamp
              change?.()
            } else {
              intervals.push(timestamp - (previousFrameAt ?? timestamp))
              previousFrameAt = timestamp
            }

            if (startedAt !== null && timestamp - startedAt >= durationMs) {
              resolve(intervals)
              return
            }
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        })

        const frameIntervals: Record<FrameSegmentName, number[]> = {
          auroraIdle: await sampleFrames(frameWindowMs),
          auroraToWallpaper: await sampleFrames(frameWindowMs, () => applyWallpaper(wallpaperUrls[0])),
          wallpaperToWallpaper: await sampleFrames(frameWindowMs, () => applyWallpaper(wallpaperUrls[1])),
          wallpaperToAurora: await sampleFrames(frameWindowMs, () => applyWallpaper(null)),
        }

        return { wallpaperDecodeMs, frameIntervals }
      }, FRAME_WINDOW_MS)

      // Let the PerformanceObserver deliver any Long Task entries caused by the wallpaper transitions.
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))

      const navigationMetrics = await page.evaluate(() => {
        const round = (value: number) => Math.round(value * 10) / 10
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
        const paints = performance.getEntriesByType('paint')
        const scripts = performance.getEntriesByType('resource')
          .filter((entry) => (entry as PerformanceResourceTiming).initiatorType === 'script')
          .map((entry) => entry as PerformanceResourceTiming)
        const longTasks = (window as Window & {
          __alaxeeLongTasks?: Array<{ startTime: number; duration: number }>
        }).__alaxeeLongTasks || []

        return {
          navigation: navigation ? {
            responseStartMs: round(navigation.responseStart),
            domContentLoadedMs: round(navigation.domContentLoadedEventEnd),
            loadEventMs: round(navigation.loadEventEnd),
            transferBytes: navigation.transferSize,
          } : null,
          firstPaintMs: paints.find((entry) => entry.name === 'first-paint')?.startTime ?? null,
          firstContentfulPaintMs: paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null,
          scriptResourceCount: scripts.length,
          scriptTransferBytes: scripts.reduce((total, item) => total + item.transferSize, 0),
          scriptEncodedBytes: scripts.reduce((total, item) => total + item.encodedBodySize, 0),
          longTaskCount: longTasks.length,
          longTaskTotalMs: round(longTasks.reduce((total, item) => total + item.duration, 0)),
        }
      })

      samples.push({
        trial,
        documentResponseWaitMs: domContentLoadedAt - navigationStartedAt,
        homeWidgetReadyMs: homeReadyAt - navigationStartedAt,
        ...navigationMetrics,
        wallpaperDecodeMs: visualMetrics.wallpaperDecodeMs,
        frameIntervals: visualMetrics.frameIntervals,
        pageErrors,
      })
    } finally {
      await context.close()
    }
  }

  const startupSummary = {
    documentResponseWaitMs: summarize(samples.map((sample) => sample.documentResponseWaitMs)),
    homeWidgetReadyMs: summarize(samples.map((sample) => sample.homeWidgetReadyMs)),
    navigationResponseStartMs: summarize(samples.flatMap((sample) => sample.navigation ? [sample.navigation.responseStartMs] : [])),
    domContentLoadedMs: summarize(samples.flatMap((sample) => sample.navigation ? [sample.navigation.domContentLoadedMs] : [])),
    loadEventMs: summarize(samples.flatMap((sample) => sample.navigation ? [sample.navigation.loadEventMs] : [])),
    firstPaintMs: summarize(samples.flatMap((sample) => sample.firstPaintMs === null ? [] : [sample.firstPaintMs])),
    firstContentfulPaintMs: summarize(samples.flatMap((sample) => sample.firstContentfulPaintMs === null ? [] : [sample.firstContentfulPaintMs])),
    scriptResourceCount: summarize(samples.map((sample) => sample.scriptResourceCount)),
    scriptTransferBytes: summarize(samples.map((sample) => sample.scriptTransferBytes)),
    scriptEncodedBytes: summarize(samples.map((sample) => sample.scriptEncodedBytes)),
    longTaskCount: summarize(samples.map((sample) => sample.longTaskCount)),
    longTaskTotalMs: summarize(samples.map((sample) => sample.longTaskTotalMs)),
    wallpaperDecodeMs: summarize(samples.map((sample) => sample.wallpaperDecodeMs)),
  }

  const wallpaperFrameSummary = Object.fromEntries(FRAME_SEGMENTS.map((segment) => {
    const intervals = samples.flatMap((sample) => sample.frameIntervals[segment])
    return [segment, summarizeFrames(intervals)]
  }))

  const report = {
    measurement: 'five fresh browser contexts, unauthenticated Home route, fixed 1440×900 viewport',
    browserVersion: browser.version(),
    trialCount: samples.length,
    frameWindowMs: FRAME_WINDOW_MS,
    startupSummary,
    wallpaperFrameSummary,
    samples: samples.map((sample) => ({
      ...sample,
      frameIntervals: Object.fromEntries(FRAME_SEGMENTS.map((segment) => [
        segment,
        summarizeFrames(sample.frameIntervals[segment]),
      ])) as Record<FrameSegment, ReturnType<typeof summarizeFrames>>,
    })),
    pageErrors: samples.flatMap((sample) => sample.pageErrors.map((message) => ({
      trial: sample.trial,
      message,
    }))),
    interpretation: [
      'Navigation and widget-ready samples are collected in five isolated browser contexts; CDN/server caches may still be warm.',
      'Home readiness waits for visible content in all five widgets, not only the first widget container.',
      'Wallpaper fixtures are deterministic 1920×1080 WebP canvas images. Images are decoded before measuring CSS apply/switch frame intervals.',
      'Frame intervals are synthetic Chromium requestAnimationFrame scheduling metrics, not physical monitor/GPU frame presentation measurements.',
      'No performance pass/fail threshold is imposed until repeatable baselines from the target hardware are available.',
    ],
  }

  const reportJson = JSON.stringify(report, null, 2)
  console.log(`[home-startup-performance-baseline] ${JSON.stringify(report)}`)

  const stepSummaryPath = process.env.GITHUB_STEP_SUMMARY
  if (stepSummaryPath) {
    await appendFile(
      stepSummaryPath,
      [
        '## Home startup and wallpaper frame-time baseline',
        '',
        'Five fresh browser contexts; metrics below report median and p75 (and p95 where useful).',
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

  expect(samples).toHaveLength(SAMPLE_COUNT)
  expect(samples.every((sample) => sample.homeWidgetReadyMs > 0)).toBe(true)
  expect(report.pageErrors, 'Home should not produce uncaught browser runtime errors.').toEqual([])
});
