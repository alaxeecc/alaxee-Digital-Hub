import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { spawn } from 'node:child_process'
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  analyzePresentMonCsv,
  parsePresentMonCsv,
  qpcTicksFromHrtime,
  qpcTicksToMilliseconds,
  renderPerformanceReportHtml,
  serializeRowsAsCsv,
} from './perf-core.mjs'

const execFileAsync = promisify(execFile)
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..')
const PRESENTMON = {
  version: '2.6.0',
  url: 'https://github.com/GameTechDev/PresentMon/releases/download/v2.6.0/PresentMon-2.6.0-x64.exe',
  sha256: 'b2a706bc6ad475749e3b7e3409263aa1e6906d45bdcf993f6dbc0f660188f1af',
}
const SCENARIOS = [
  { name: 'Aurora idle', description: 'Aurora 背景和粒子纹理持续运行，无指针操作' },
  { name: 'Home full widgets', description: 'Home 五个微件完整显示，观察常驻动效和布局' },
  { name: 'Wallpaper transitions', description: '本地 1920×1080 WebP 夹具在 Aurora 与壁纸材质之间切换' },
  { name: 'Concurrent interactions', description: 'Hero、Weather、Search、快捷入口和 Workspace 连续指针交互' },
]
const SCENARIO_DURATION_MS = 6500
const CAPTURE_DURATION_SECONDS = 42
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function powershellPath() {
  const root = process.env.SystemRoot || 'C:\\Windows'
  return path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

async function runPowerShell(scriptName, args = []) {
  const scriptPath = path.join(SCRIPT_DIR, scriptName)
  const result = await execFileAsync(powershellPath(), [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, ...args,
  ], { windowsHide: true, maxBuffer: 4 * 1024 * 1024, timeout: 30_000 })
  const output = result.stdout.trim()
  if (!output) throw new Error(scriptName + ' returned no JSON output')
  return JSON.parse(output)
}

function localAppData() {
  return process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
}

async function sha256File(filePath) {
  const bytes = await readFile(filePath)
  return createHash('sha256').update(bytes).digest('hex')
}

async function ensurePresentMon() {
  const installDir = path.join(localAppData(), 'ALAXEE', 'StartPerformance', 'tools', PRESENTMON.version)
  const exePath = path.join(installDir, 'PresentMon-2.6.0-x64.exe')
  await mkdir(installDir, { recursive: true })
  try {
    const existingHash = await sha256File(exePath)
    if (existingHash === PRESENTMON.sha256) return exePath
    await rm(exePath, { force: true })
    console.warn('PresentMon 本地缓存哈希不匹配，已删除并重新下载。')
  } catch {
    // First installation.
  }

  console.log('正在下载官方 PresentMon ' + PRESENTMON.version + '…')
  const response = await fetch(PRESENTMON.url, { redirect: 'follow' })
  if (!response.ok) throw new Error('PresentMon download failed: HTTP ' + response.status)
  const bytes = Buffer.from(await response.arrayBuffer())
  const actualHash = createHash('sha256').update(bytes).digest('hex')
  if (actualHash !== PRESENTMON.sha256) {
    throw new Error('PresentMon SHA-256 校验失败，文件不会运行。Expected ' + PRESENTMON.sha256 + ', received ' + actualHash)
  }
  const temporaryPath = exePath + '.download'
  await writeFile(temporaryPath, bytes, { flag: 'w' })
  await rm(exePath, { force: true })
  const { rename } = await import('node:fs/promises')
  await rename(temporaryPath, exePath)
  console.log('PresentMon SHA-256 验证通过。')
  return exePath
}

function quoteWindowsArgument(value) {
  const text = String(value)
  if (!text.length) return '""'
  if (!/[\\s"]/u.test(text)) return text
  return '"' + text.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/g, '$1$1') + '"'
}

function spawnElevatedPresentMon(exePath, csvPath, pidFile, sessionName) {
  const args = [
    '--process_name', 'msedge.exe',
    '--output_file', csvPath,
    '--timed', String(CAPTURE_DURATION_SECONDS),
    '--terminate_after_timed',
    '--write_display_metadata',
    '--qpc_time',
    '--v2_metrics',
    '--session_name', sessionName,
    '--no_console_stats',
  ]
  const argumentLine = args.map(quoteWindowsArgument).join(' ')
  const child = spawn(powershellPath(), [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', path.join(SCRIPT_DIR, 'run-presentmon-elevated.ps1'),
    '-ExecutablePath', exePath,
    '-ArgumentLine', argumentLine,
    '-PidFile', pidFile,
  ], { windowsHide: true, stdio: 'ignore' })
  let spawnError = null
  child.once('error', (error) => { spawnError = error })
  const done = new Promise((resolve) => child.once('close', (code) => resolve({ code, spawnError })))
  return { child, done }
}

async function waitForCaptureReady(pidFile, wrapperDone) {
  const deadline = Date.now() + 45_000
  while (Date.now() < deadline) {
    const wrapper = await Promise.race([wrapperDone, wait(150).then(() => null)])
    if (wrapper?.spawnError) throw wrapper.spawnError
    if (wrapper && wrapper.code !== 0) throw new Error('PresentMon elevation/launch failed. Approve the Windows permission prompt and retry.')
    try {
      const pid = Number((await readFile(pidFile, 'utf8')).trim())
      if (Number.isSafeInteger(pid) && pid > 0) {
        if (!isProcessRunning(pid)) {
          throw new Error('PresentMon exited before its capture session became ready. No performance values will be fabricated.')
        }
        // PresentMon buffers file output and flushes it when the capture closes.
        // Waiting for CSV headers here would consume the entire timed capture before scenarios begin.
        await wait(500)
        if (!isProcessRunning(pid)) {
          throw new Error('PresentMon exited during capture startup. No performance values will be fabricated.')
        }
        return pid
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('PresentMon exited')) throw error
      // The UAC prompt or process startup may still be in progress.
    }
    await wait(250)
  }
  throw new Error('Timed out waiting for the elevated PresentMon process to start. No performance values will be fabricated.')
}

function isProcessRunning(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code === 'EPERM'
  }
}

async function waitForProcessExit(pid, timeoutMs = 55_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!isProcessRunning(pid)) return true
    await wait(400)
  }
  return false
}

async function collectBrowserProcessIds(profileDir) {
  const result = await runPowerShell('read-edge-process-tree.ps1', [profileDir])
  return result.processIds ?? []
}

async function buildWallpaperFixture(page) {
  return page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1920
    canvas.height = 1080
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas 2D context unavailable')
    const gradient = context.createLinearGradient(0, 0, 1920, 1080)
    gradient.addColorStop(0, '#101a37')
    gradient.addColorStop(0.48, '#1c2347')
    gradient.addColorStop(1, '#123344')
    context.fillStyle = gradient
    context.fillRect(0, 0, canvas.width, canvas.height)
    for (let index = 0; index < 160; index += 1) {
      const x = (index * 193) % canvas.width
      const y = (index * 317) % canvas.height
      const radius = 1 + (index % 3)
      context.beginPath()
      context.arc(x, y, radius, 0, Math.PI * 2)
      context.fillStyle = 'rgba(190,220,255,' + (0.12 + (index % 5) * 0.035) + ')'
      context.fill()
    }
    const blob = await new Promise((resolve, reject) => canvas.toBlob(
      (value) => value ? resolve(value) : reject(new Error('WebP fixture encoding failed')),
      'image/webp',
      0.9,
    ))
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(new Error('WebP fixture read failed'))
      reader.readAsDataURL(blob)
    })
    const image = new Image()
    image.src = dataUrl
    const decodeStarted = performance.now()
    await image.decode()
    return {
      dataUrl,
      width: image.naturalWidth,
      height: image.naturalHeight,
      bytes: blob.size,
      decodeMs: performance.now() - decodeStarted,
    }
  })
}

async function readCdpMetrics(session) {
  const response = await session.send('Performance.getMetrics')
  return Object.fromEntries((response.metrics ?? []).map((item) => [item.name, item.value]))
}

function metricDelta(before, after) {
  const output = {}
  for (const key of ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'JSHeapUsedSize', 'Nodes', 'JSEventListeners']) {
    if (Number.isFinite(before[key]) && Number.isFinite(after[key])) output[key] = after[key] - before[key]
  }
  return output
}

async function runScenario(page, cdp, scenario, durationMs, wallpaperDataUrl, qpcFrequencyHz) {
  await page.evaluate(() => {
    const state = window.__ALAXEE_PERF__
    if (state) { state.loaf.length = 0; state.longTasks.length = 0 }
  })
  const beforeCdp = await readCdpMetrics(cdp)
  const startQpcTicks = qpcTicksFromHrtime(process.hrtime.bigint(), qpcFrequencyHz)
  if (scenario === 'Aurora idle') {
    await wait(durationMs)
  } else if (scenario === 'Home full widgets') {
    await wait(durationMs)
  } else if (scenario === 'Wallpaper transitions') {
    await page.evaluate(async (parameters) => {
      const root = document.documentElement
      root.dataset.visualPreset = 'aurora'
      root.style.setProperty('--wallpaper-image', 'url("' + parameters.image + '")')
      root.style.setProperty('--wallpaper-blur', '0px')
      root.style.setProperty('--wallpaper-overlay', '.42')
      let active = false
      const timer = window.setInterval(() => {
        active = !active
        if (active) root.dataset.wallpaper = 'true'
        else delete root.dataset.wallpaper
      }, 1100)
      await new Promise((resolve) => window.setTimeout(resolve, parameters.durationMs))
      window.clearInterval(timer)
      delete root.dataset.wallpaper
      root.style.removeProperty('--wallpaper-image')
      root.style.removeProperty('--wallpaper-blur')
      root.style.removeProperty('--wallpaper-overlay')
    }, { image: wallpaperDataUrl, durationMs })
  } else if (scenario === 'Concurrent interactions') {
    const selectors = ['.hero-card', '.weather-card', '.search-panel', '.shortcut-section', '.workspace-teaser']
    const end = Date.now() + durationMs
    let index = 0
    while (Date.now() < end) {
      const locator = page.locator(selectors[index % selectors.length]).first()
      const bounds = await locator.boundingBox()
      if (bounds) {
        await page.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.5, { steps: 3 })
      }
      if (index % 2 === 0) await page.locator('.search-panel input').focus().catch(() => {})
      else await page.locator('.search-panel input').evaluate((input) => input.blur()).catch(() => {})
      index += 1
      await wait(280)
    }
  }

  const endQpcTicks = qpcTicksFromHrtime(process.hrtime.bigint(), qpcFrequencyHz)
  const browserMetrics = await page.evaluate(() => {
    const state = window.__ALAXEE_PERF__ || { loaf: [], longTasks: [], loafSupported: false }
    const loaf = state.loaf
    const longTasks = state.longTasks
    const sum = (values) => values.reduce((total, value) => total + value, 0)
    const durations = loaf.map((entry) => entry.duration)
    const blocking = loaf.map((entry) => entry.blockingDuration)
    const layoutDurations = loaf.map((entry) => entry.styleAndLayoutDuration).filter((value) => value > 0)
    const backdrop = document.querySelector('.ambient-backdrop')
    const before = backdrop ? getComputedStyle(backdrop, '::before') : null
    const after = backdrop ? getComputedStyle(backdrop, '::after') : null
    const glass = document.querySelector('.glass-panel')
    const glassStyle = glass ? getComputedStyle(glass) : null
    const animations = document.getAnimations().map((animation) => {
      const effect = animation.effect
      const timing = effect && effect.getComputedTiming ? effect.getComputedTiming() : null
      const target = effect && effect.target
      return {
        name: animation.animationName ?? 'web-animation',
        playState: animation.playState,
        durationMs: timing?.duration ?? null,
        targetClass: target?.getAttribute?.('class') ?? target?.tagName ?? 'unknown',
      }
    })
    return {
      longAnimationFrames: {
        supported: Boolean(state.loafSupported),
        count: loaf.length,
        durationMs: sum(durations),
        blockingDurationMs: sum(blocking),
        styleAndLayoutDurationMs: sum(layoutDurations),
        p95DurationMs: durations.length ? durations.slice().sort((a, b) => a - b)[Math.ceil(durations.length * 0.95) - 1] : null,
        worst: loaf.slice().sort((a, b) => b.blockingDuration - a.blockingDuration).slice(0, 5),
      },
      longTasks: {
        count: longTasks.length,
        durationMs: sum(longTasks.map((entry) => entry.duration)),
        worst: longTasks.slice().sort((a, b) => b.duration - a.duration).slice(0, 5),
      },
      effectSnapshot: {
        preset: document.documentElement.dataset.visualPreset ?? null,
        wallpaper: document.documentElement.dataset.wallpaper === 'true',
        ambientBlur: before?.filter ?? null,
        ambientAnimation: before?.animationName ?? null,
        ambientDuration: before?.animationDuration ?? null,
        textureAnimation: after?.animationName ?? null,
        textureDuration: after?.animationDuration ?? null,
        glassBackdropFilter: glassStyle?.backdropFilter ?? null,
        activeAnimationCount: animations.length,
        animations,
      },
    }
  })
  const afterCdp = await readCdpMetrics(cdp)
  return {
    name: scenario,
    startQpcTicks: startQpcTicks.toString(),
    endQpcTicks: endQpcTicks.toString(),
    durationMs: qpcTicksToMilliseconds(endQpcTicks - startQpcTicks, qpcFrequencyHz),
    browser: browserMetrics,
    cdpDelta: metricDelta(beforeCdp, afterCdp),
  }
}

async function writeReport(report, outputDir, rawCsv, targetRows) {
  await mkdir(outputDir, { recursive: true })
  await writeFile(path.join(outputDir, 'report.html'), renderPerformanceReportHtml(report), 'utf8')
  await writeFile(path.join(outputDir, 'metrics.json'), JSON.stringify(report, null, 2), 'utf8')
  await writeFile(path.join(outputDir, 'frames.csv'), serializeRowsAsCsv(targetRows), 'utf8')
  await writeFile(path.join(outputDir, 'presentmon-raw.csv'), rawCsv, 'utf8')
  return {
    html: path.join(outputDir, 'report.html'),
    json: path.join(outputDir, 'metrics.json'),
    frames: path.join(outputDir, 'frames.csv'),
    raw: path.join(outputDir, 'presentmon-raw.csv'),
  }
}

async function main() {
  if (process.platform !== 'win32') throw new Error('perf:local 仅在 Windows 10/11 桌面环境运行。')
  const device = await runPowerShell('windows-device-inventory.ps1')
  if (!device.displays?.length) throw new Error('Windows did not return any active display devices.')
  const selectedDisplay = device.recommendedDisplay
  const qpcFrequencyHz = Number(device.qpcClock?.frequencyHz)
  if (!device.qpcClock?.isHighResolution || !Number.isSafeInteger(qpcFrequencyHz) || qpcFrequencyHz <= 0) {
    throw new Error('Windows did not expose a valid high-resolution QueryPerformanceCounter frequency.')
  }
  const warnings = []
  if (!selectedDisplay?.refreshRateHz) warnings.push('无法读取目标显示器当前刷新率；已选择 Windows 返回的第一个活动屏幕。')
  if (!device.gpus?.length) warnings.push('Windows CIM did not return GPU adapter details.')
  const exePath = await ensurePresentMon()
  const cacheDir = path.join(localAppData(), 'ALAXEE', 'StartPerformance')
  const runId = new Date().toISOString().replace(/[:.]/g, '-')
  const outputDir = path.join(cacheDir, 'reports', runId)
  const profileDir = path.join(os.tmpdir(), 'AlaxeeStartPerf-' + runId.replace(/[^a-zA-Z0-9-]/g, ''))
  const csvPath = path.join(outputDir, 'presentmon-raw.csv')
  const pidFile = path.join(outputDir, 'presentmon.pid')
  await mkdir(outputDir, { recursive: true })
  await mkdir(profileDir, { recursive: true })

  const report = {
    generatedAt: new Date().toISOString(),
    presentMonVersion: PRESENTMON.version,
    presentMonAssetSha256: PRESENTMON.sha256,
    device,
    browserVersion: null,
    browserChannel: 'msedge',
    captureClock: 'Raw Windows QueryPerformanceCounter ticks; Node/libuv process.hrtime and PresentMon --qpc_time share this clock domain.',
    qpcFrequencyHz,
    scenarios: [],
    warnings,
    captureValid: false,
  }
  let context = null
  let presentMonPid = null
  let capturePromise = null
  let rawCsv = ''
  let targetProcessIds = []
  let wallpaper = null

  try {
    console.log('正在启动独立 Microsoft Edge 测试窗口…')
    const monitor = selectedDisplay ?? device.displays[0]
    const launchArgs = [
      '--window-position=' + monitor.x + ',' + monitor.y,
      '--window-size=' + monitor.width + ',' + monitor.height,
    ]
    context = await chromium.launchPersistentContext(profileDir, {
      channel: 'msedge',
      headless: false,
      viewport: null,
      locale: 'zh-CN',
      timezoneId: 'Asia/Seoul',
      colorScheme: 'dark',
      reducedMotion: 'no-preference',
      args: launchArgs,
    })
    report.browserVersion = context.browser()?.version() ?? 'unknown'
    const page = context.pages()[0] ?? await context.newPage()
    await page.addInitScript(() => {
      const state = { loaf: [], longTasks: [], loafSupported: false }
      window.__ALAXEE_PERF__ = state
      if (!('PerformanceObserver' in window)) return
      try {
        if (PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const styleAndLayoutDuration = entry.styleAndLayoutStart > 0
                ? Math.max(0, entry.startTime + entry.duration - entry.styleAndLayoutStart)
                : 0
              state.loaf.push({
                startTime: entry.startTime,
                duration: entry.duration,
                blockingDuration: entry.blockingDuration,
                renderStart: entry.renderStart,
                styleAndLayoutStart: entry.styleAndLayoutStart,
                styleAndLayoutDuration,
                scripts: (entry.scripts ?? []).slice(0, 5).map((script) => ({
                  duration: script.duration,
                  forcedStyleAndLayoutDuration: script.forcedStyleAndLayoutDuration,
                  invoker: script.invoker,
                  sourceURL: script.sourceURL,
                  sourceFunctionName: script.sourceFunctionName,
                })),
              })
            }
          })
          observer.observe({ type: 'long-animation-frame', buffered: true })
          state.loafSupported = true
        }
      } catch {
        state.loafSupported = false
      }
      try {
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) state.longTasks.push({ startTime: entry.startTime, duration: entry.duration })
        })
        observer.observe({ type: 'longtask', buffered: true })
      } catch {
        // Long Tasks is an optional fallback/companion signal.
      }
    })

    await page.goto(process.env.ALAXEE_PERF_URL || 'https://alaxee-start.pages.dev', { waitUntil: 'domcontentloaded', timeout: 60_000 })
    const readySelectors = ['.hero-card', '.weather-card', '.search-panel', '.shortcut-widget', '.workspace-teaser']
    for (const selector of readySelectors) await page.locator(selector).waitFor({ state: 'visible', timeout: 35_000 })
    await page.evaluate(async () => { if (document.fonts?.ready) await document.fonts.ready })
    await page.evaluate(() => {
      document.documentElement.dataset.visualPreset = 'aurora'
      delete document.documentElement.dataset.wallpaper
    })
    wallpaper = await buildWallpaperFixture(page)
    report.wallpaperFixture = {
      width: wallpaper.width,
      height: wallpaper.height,
      bytes: wallpaper.bytes,
      decodeMs: wallpaper.decodeMs,
      format: 'image/webp',
    }
    const cdp = await context.newCDPSession(page)
    await cdp.send('Performance.enable')

    const initialProcessIds = await collectBrowserProcessIds(profileDir)
    if (!initialProcessIds.length) warnings.push('无法从独立 Edge 用户配置目录识别进程树；PresentMon 数据将无法归属时被标记为无效。')
    const sessionName = 'AlaxeeStartPerf' + Date.now()
    const started = spawnElevatedPresentMon(exePath, csvPath, pidFile, sessionName)
    presentMonPid = await waitForCaptureReady(pidFile, started.done)
    console.log('PresentMon 正在采集 Edge 显示帧。若 Windows 显示权限确认窗口，请允许一次。')

    for (const scenario of SCENARIOS) {
      console.log('正在测量：' + scenario.name + '…')
      const result = await runScenario(page, cdp, scenario.name, SCENARIO_DURATION_MS, wallpaper.dataUrl, qpcFrequencyHz)
      result.description = scenario.description
      report.scenarios.push(result)
    }

    const finalProcessIds = await collectBrowserProcessIds(profileDir).catch(() => [])
    targetProcessIds = [...new Set([...initialProcessIds, ...finalProcessIds].map(Number))]
    const stopped = await waitForProcessExit(presentMonPid, CAPTURE_DURATION_SECONDS * 1000 + 15_000)
    if (!stopped) {
      warnings.push('PresentMon exceeded its timed capture window and was terminated by the runner.')
      try { process.kill(presentMonPid, 'SIGTERM') } catch { /* already exited */ }
    }
    rawCsv = await readFile(csvPath, 'utf8').catch(() => '')
    if (!rawCsv) warnings.push('PresentMon did not produce a CSV file.')
    for (const scenario of report.scenarios) {
      scenario.presentMon = analyzePresentMonCsv(
        rawCsv,
        targetProcessIds,
        scenario.startQpcTicks,
        scenario.endQpcTicks,
        { qpcFrequencyHz },
      )
    }
    report.targetEdgeProcessIds = targetProcessIds
    report.captureValid = report.scenarios.length === SCENARIOS.length && report.scenarios.every((scenario) => scenario.presentMon.captureValid)
    const targetRows = report.scenarios.flatMap((scenario) => scenario.presentMon.frames)
    for (const scenario of report.scenarios) delete scenario.presentMon.frames
    const edgeFamilyRows = parsePresentMonCsv(rawCsv).rows.filter((row) => targetProcessIds.includes(Number(row.ProcessID)))
    const edgeFamilyCsv = serializeRowsAsCsv(edgeFamilyRows)
    const files = await writeReport(report, outputDir, edgeFamilyCsv, targetRows)
    console.log('')
    console.log('ALAXEE Start 本机性能基线报告已生成：')
    console.log(files.html)
    console.log(files.json)
    console.log(files.frames)
    if (report.captureValid) console.log('PresentMon 实际显示帧采集有效。首次运行仅建立基线，不应用性能阈值。')
    else {
      console.error('PresentMon 实际显示帧采集无效。报告中已列明原因；未伪造 FPS。')
      process.exitCode = 2
    }
  } finally {
    if (presentMonPid && isProcessRunning(presentMonPid)) {
      try { process.kill(presentMonPid, 'SIGTERM') } catch { /* already stopped */ }
    }
    if (context) await context.close().catch(() => {})
    await rm(profileDir, { recursive: true, force: true }).catch(() => {})
  }
}

main().catch((error) => {
  console.error('ALAXEE Start 本机性能检测未能完成：' + (error?.stack || error))
  console.error('没有生成或宣称有效的实际帧率数据。')
  process.exitCode = 1
})
