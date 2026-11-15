import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createServer, request as requestHttp } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import net from 'node:net'
import dgram from 'node:dgram'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { inspectPortableProfileStore } from './profile-inventory.mjs'
import { discoverCoreProcesses } from './diagnose.mjs'
import {
  ALLOWED_ORIGINS,
  CONTROLLER_PORT_END,
  CONTROLLER_PORT_START,
  DOWNLOAD_HOST,
  DOWNLOAD_HOSTS,
  DOWNLOAD_INTERVAL_MS,
  DOWNLOAD_BUSY_RETRY_INTERVAL_MS,
  DOWNLOAD_PATH,
  DOWNLOAD_SAMPLE_BYTES,
  DOWNLOAD_MIN_SAMPLE_BYTES,
  DOWNLOAD_STREAM_COUNT,
  aggregateParallelDownloadSamples,
  aggregateSingleDownloadSample,
  getRecommendedDownloadSampleBytes,
  getDownloadRetrySampleBytes,
  getDownloadRetryDelayMs,
  LATENCY_HOST,
  LATENCY_INTERVAL_MS,
  LATENCY_PATH,
  MAIN_PROXY_PORT,
  NETWORK_AGENT_PORT,
  NETWORK_BUSY_THRESHOLD_BYTES_PER_SECOND,
  SESSION_IDLE_AFTER_MS,
  SIDECAR_CONFIG_SHA256,
  SIDECAR_DNS_PORT,
  SIDECAR_PROXY_PORT,
  SMART_GROUP_NAME,
  buildPublicStatus,
  buildSidecarConfig,
  getInjectedRule,
  getRuleHitCount,
  parseCurlResult,
  isAllowedOrigin,
  selectUniqueActiveCoreCandidate,
  matchesMihomoCoreIdentity,
  calculateDirectionalTraffic,
  createRetryableAsyncOperation,
} from './agent-core.mjs'

const execFileAsync = promisify(execFile)
const AGENT_HOST = '127.0.0.1'
const MAX_CURL_LATENCY_MS = 12_000
const MAX_CURL_DOWNLOAD_MS = 12_000
const MAX_CURL_ADAPTIVE_DOWNLOAD_MS = 20_000
const REQUIRED_WORK_FILES = [
  'country.mmdb', 'geoip.metadb', 'geoip.dat', 'geosite.dat',
  'ASN.mmdb', 'BundleMRS.7z', 'Model.bin',
]
const SCRIPT_PATH = fileURLToPath(import.meta.url)

const state = {
  sessionActive: false,
  sidecarReady: false,
  lastHeartbeatAt: 0,
  lastError: null,
  startupStage: null,
  startupStageStartedAt: null,
  traffic: { state: 'unknown', bytesPerSecond: null },
  directionalTraffic: { state: 'unknown', uploadBytesPerSecond: null, downloadBytesPerSecond: null, sampledAt: null },
  latencySamples: { vpsVless: [], edgeTunnelSmart: [] },
  downloadPairs: [],
  lastMeasurement: null,
}

let httpServer = null
let runtime = null
let tickTimer = null
let idleTimer = null
let tickInFlight = false
let tickTask = null
let sessionGeneration = 0
const activeCurlProcesses = new Set()
let cycleIndex = 0
let nextDownloadAt = 0
let downloadFailureCount = 0
let shutdownRequested = false
let sessionMutationQueue = Promise.resolve()
let directionalTrafficTimer = null
let directionalTrafficInFlight = false
let previousAdapterCounters = null
let previousAdapterSampledAt = 0
let directionalTrafficGeneration = 0

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function setStartupStage(stage) {
  state.startupStage = stage
  state.startupStageStartedAt = stage ? Date.now() : null
}

function enqueueSessionMutation(operation) {
  const next = sessionMutationQueue.then(operation, operation)
  sessionMutationQueue = next.catch(() => {})
  return next
}

function isCurrentSession(generation) {
  return generation === sessionGeneration && state.sessionActive && state.sidecarReady
}

function cancelActiveMeasurementProcesses() {
  for (const child of activeCurlProcesses) {
    try { child.kill() } catch {}
  }
}

function jsonResponse(response, statusCode, payload, origin) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'private, no-store, max-age=0',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  }
  if (origin && isAllowedOrigin(origin)) {
    headers['access-control-allow-origin'] = origin
    headers.vary = 'Origin'
  }
  response.writeHead(statusCode, headers)
  response.end(JSON.stringify(payload))
}

function safeErrorCode(error) {
  const message = error instanceof Error ? error.message : String(error)
  const allowed = /^[a-z0-9_:-]{1,80}$/i
  return allowed.test(message) ? message : 'network_monitor_runtime_error'
}

function readRequestBody(request, maximumBytes = 2048) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > maximumBytes) {
        reject(new Error('request_body_too_large'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

function checkHostHeader(request) {
  const host = String(request.headers.host ?? '').toLowerCase()
  return host === `${AGENT_HOST}:${NETWORK_AGENT_PORT}`
}

function probeTcp(port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: AGENT_HOST, port })
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(value)
    }
    socket.setTimeout(timeoutMs, () => finish(false))
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
  })
}


function probeUdpPortAvailable(port) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4')
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      try { socket.close() } catch {}
      resolve(value)
    }
    socket.once('error', () => finish(false))
    socket.bind(port, AGENT_HOST, () => finish(true))
  })
}

async function findAvailableControllerPort() {
  for (let port = CONTROLLER_PORT_START; port <= CONTROLLER_PORT_END; port += 1) {
    if (!(await probeTcp(port, 150))) return port
  }
  throw new Error('controller_port_unavailable')
}

async function sha256File(filePath) {
  const hash = createHash('sha256')
  await new Promise((resolve, reject) => {
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', resolve)
  })
  return hash.digest('hex')
}

async function isRegularFile(filePath) {
  try {
    const info = await stat(filePath)
    return info.isFile()
  } catch {
    return false
  }
}

async function findSavedSidecar(portableDataDir) {
  const sidecarsRoot = path.join(portableDataDir, 'alaxee-sidecars')
  let entries
  try {
    entries = await readdir(sidecarsRoot, { withFileTypes: true })
  } catch {
    throw new Error('sidecar_directory_missing')
  }

  const matches = []
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^EdgeTunnel-[A-Za-z0-9-]+$/.test(entry.name)) continue
    const directory = path.join(sidecarsRoot, entry.name)
    const configPath = path.join(directory, 'config.yaml')
    const workDirectory = path.join(directory, 'work')
    if (!(await isRegularFile(configPath))) continue
    const digest = await sha256File(configPath)
    if (digest !== SIDECAR_CONFIG_SHA256) continue
    const missingWorkFiles = []
    for (const name of REQUIRED_WORK_FILES) {
      if (!(await isRegularFile(path.join(workDirectory, name)))) missingWorkFiles.push(name)
    }
    if (missingWorkFiles.length > 0) throw new Error('sidecar_work_resources_incomplete')
    matches.push({ directory, configPath, workDirectory, digest })
  }

  if (matches.length === 0) throw new Error('verified_edge_sidecar_not_found')
  if (matches.length !== 1) throw new Error('multiple_verified_edge_sidecars_found')
  return matches[0]
}

async function getWindowsPhysicalAdapterCounters() {
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$adapters = @(',
    "  Get-NetAdapter -Physical -ErrorAction Stop |",
    "    Where-Object { $_.Status -eq 'Up' } |",
    '    ForEach-Object {',
    '      $statistics = Get-NetAdapterStatistics -Name $_.Name -ErrorAction Stop',
    '      [pscustomobject]@{',
    '        interfaceIndex = [int]$_.ifIndex',
    '        receivedBytes = [long]$statistics.ReceivedBytes',
    '        sentBytes = [long]$statistics.SentBytes',
    '      }',
    '    }',
    ')',
    "if ($adapters.Count -eq 0) { [Console]::Write('[]') }",
    'else { ConvertTo-Json -InputObject $adapters -Compress -Depth 3 }',
  ].join('\n')
  const result = await execFileAsync(powershell, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script,
  ], { windowsHide: true, timeout: 8000, maxBuffer: 16 * 1024 })
  const parsed = JSON.parse(result.stdout.trim())
  const rows = Array.isArray(parsed) ? parsed : parsed ? [parsed] : []
  return rows.map((row) => ({
    interfaceIndex: Number(row.interfaceIndex),
    receivedBytes: Number(row.receivedBytes),
    sentBytes: Number(row.sentBytes),
  }))
}

function resetDirectionalTraffic() {
  directionalTrafficGeneration += 1
  clearInterval(directionalTrafficTimer)
  directionalTrafficTimer = null
  previousAdapterCounters = null
  previousAdapterSampledAt = 0
  state.directionalTraffic = {
    state: 'unknown',
    uploadBytesPerSecond: null,
    downloadBytesPerSecond: null,
    sampledAt: null,
  }
}

async function sampleDirectionalTraffic() {
  if (!state.sessionActive || !state.sidecarReady || directionalTrafficInFlight) return
  const generation = directionalTrafficGeneration
  directionalTrafficInFlight = true
  try {
    const current = await getWindowsPhysicalAdapterCounters()
    if (generation !== directionalTrafficGeneration || !state.sessionActive || !state.sidecarReady) return
    const sampledAt = Date.now()
    const rates = calculateDirectionalTraffic(
      previousAdapterCounters,
      current,
      sampledAt - previousAdapterSampledAt,
    )
    previousAdapterCounters = current
    previousAdapterSampledAt = sampledAt
    state.directionalTraffic = rates.available
      ? {
          state: 'available',
          uploadBytesPerSecond: rates.uploadBytesPerSecond,
          downloadBytesPerSecond: rates.downloadBytesPerSecond,
          sampledAt,
        }
      : {
          state: 'unknown',
          uploadBytesPerSecond: null,
          downloadBytesPerSecond: null,
          sampledAt: null,
        }
  } catch {
    previousAdapterCounters = null
    previousAdapterSampledAt = 0
    if (generation === directionalTrafficGeneration && state.sessionActive && state.sidecarReady) {
      state.directionalTraffic = {
        state: 'unknown',
        uploadBytesPerSecond: null,
        downloadBytesPerSecond: null,
        sampledAt: null,
      }
    }
  } finally {
    directionalTrafficInFlight = false
  }
}

function startDirectionalTrafficMonitor() {
  resetDirectionalTraffic()
  void sampleDirectionalTraffic()
  directionalTrafficTimer = setInterval(() => { void sampleDirectionalTraffic() }, 5000)
  directionalTrafficTimer.unref?.()
}

async function checkNetworkActivity() {
  try {
    const before = await getWindowsPhysicalAdapterCounters()
    if (!before.length) return { available: false, state: 'unknown', bytesPerSecond: null }
    await delay(3000)
    const after = await getWindowsPhysicalAdapterCounters()
    const rates = calculateDirectionalTraffic(before, after, 3000)
    if (!rates.available) return { available: false, state: 'unknown', bytesPerSecond: null }
    const rate = rates.uploadBytesPerSecond + rates.downloadBytesPerSecond
    return {
      available: true,
      state: rate > NETWORK_BUSY_THRESHOLD_BYTES_PER_SECOND ? 'busy' : 'safe',
      bytesPerSecond: rate,
    }
  } catch {
    return { available: false, state: 'unknown', bytesPerSecond: null }
  }
}

async function requestControllerJson(pathname) {
  if (!runtime?.controllerPort || !runtime?.controllerSecret) throw new Error('controller_not_ready')
  const response = await fetch(`http://${AGENT_HOST}:${runtime.controllerPort}${pathname}`, {
    headers: { Authorization: `Bearer ${runtime.controllerSecret}` },
    signal: AbortSignal.timeout(5000),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`controller_http_${response.status}`)
  return response.json()
}

async function getRuleCount(host) {
  const rules = await requestControllerJson('/rules')
  const rule = getInjectedRule(rules, host)
  return rule ? getRuleHitCount(rule) : null
}

function runCurlRequest(proxyPort, url, purpose, requestedBytes = 0, streamIndex = 0) {
  const maximumTime = purpose === 'download'
    ? (requestedBytes > DOWNLOAD_SAMPLE_BYTES ? MAX_CURL_ADAPTIVE_DOWNLOAD_MS : MAX_CURL_DOWNLOAD_MS)
    : MAX_CURL_LATENCY_MS
  const argumentsList = [
    '--silent', '--show-error', '--output', 'NUL',
    '--proxy', `http://${AGENT_HOST}:${proxyPort}`, '--noproxy', '',
    '--connect-timeout', '6', '--max-time', String(Math.ceil(maximumTime / 1000)),
    '--max-filesize', String(purpose === 'download' ? requestedBytes : 65_536),
    '--http1.1', '--header', 'Accept-Encoding: identity',
    '--header', 'Cache-Control: no-cache', '--header', 'Pragma: no-cache',
  ]
  if (purpose === 'download') {
    const rangeStart = streamIndex * requestedBytes
    const rangeEnd = rangeStart + requestedBytes - 1
    argumentsList.push('--range', `${rangeStart}-${rangeEnd}`)
  }
  argumentsList.push('--write-out', '%{http_code}|%{time_pretransfer}|%{time_starttransfer}|%{time_total}|%{size_download}', url)

  return new Promise((resolve) => {
    let stdout = ''
    let timedOut = false
    let settled = false
    let requestStartedAtMs = null
    let processError = null
    const child = spawn('curl.exe', argumentsList, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    activeCurlProcesses.add(child)
    child.once('spawn', () => {
      requestStartedAtMs = Number(process.hrtime.bigint()) / 1_000_000
    })
    const timer = setTimeout(() => {
      timedOut = true
      try { child.kill() } catch {}
    }, maximumTime + 2500)
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ ...result, requestStartedAtMs })
    }
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => { if (stdout.length < 4096) stdout += chunk })
    // An error can mean either spawn failure or a failed attempt to kill a child.
    // Keep it tracked and wait for 'close' before allowing session teardown to drain.
    child.once('error', (error) => {
      processError = error
    })
    child.once('close', (exitCode) => {
      activeCurlProcesses.delete(child)
      if (processError && child.pid === undefined) {
        finish({
          success: false,
          failureClass: processError.code === 'ENOENT' ? 'curl_not_found' : 'curl_process_error',
        })
        return
      }
      const parsed = parseCurlResult(stdout, purpose, purpose === 'download' ? requestedBytes : 0)
      let failureClass = parsed.failureClass
      if (timedOut || exitCode === 28) failureClass = 'timeout'
      else if (processError) failureClass = 'curl_process_error'
      else if (exitCode === 5) failureClass = 'proxy_resolution_failure'
      else if (exitCode === 6) failureClass = 'destination_dns_failure'
      else if (exitCode === 7) failureClass = 'proxy_or_destination_connect_failure'
      else if ([35, 60].includes(exitCode)) failureClass = 'tls_failure'
      else if (exitCode !== 0 && !failureClass) failureClass = 'curl_error'
      const success = exitCode === 0 && !timedOut && !processError && parsed.success
      finish({ ...parsed, success, failureClass: success ? null : failureClass ?? 'curl_exit_unknown', curlExitCode: exitCode, timedOut })
    })
  })
}

async function runCurl(proxyPort, url, purpose, requestedBytes = DOWNLOAD_SAMPLE_BYTES, streamCount = DOWNLOAD_STREAM_COUNT) {
  if (purpose !== 'download') return runCurlRequest(proxyPort, url, purpose)
  const count = Number.isSafeInteger(streamCount) && streamCount > 0 ? streamCount : DOWNLOAD_STREAM_COUNT
  const streams = await Promise.all(Array.from({ length: count }, (_, streamIndex) =>
    runCurlRequest(proxyPort, url, purpose, requestedBytes, streamIndex),
  ))
  const failed = streams.find((sample) => !sample.success)
  if (failed) {
    const failedStreams = streams.filter((sample) => !sample.success)
    const timedOutStreamCount = failedStreams.filter((sample) =>
      sample.timedOut === true || sample.failureClass === 'timeout',
    ).length
    return {
      success: false,
      failureClass: timedOutStreamCount > 0 ? 'timeout' : (failed.failureClass ?? 'download_stream_failed'),
      failedStreamCount: failedStreams.length,
      timedOutStreamCount,
      failedStreams: failedStreams.map((sample) => ({
        failureClass: sample.failureClass ?? 'download_stream_failed',
        curlExitCode: Number.isInteger(sample.curlExitCode) ? sample.curlExitCode : null,
        timedOut: sample.timedOut === true,
        httpStatusCode: Number.isInteger(sample.httpStatusCode) ? sample.httpStatusCode : null,
      })),
    }
  }
  if (count === 1) return aggregateSingleDownloadSample(streams[0])

  const aggregate = aggregateParallelDownloadSamples(streams)
  if (!aggregate.success) return aggregate
  return {
    ...streams[0],
    ...aggregate,
    streamCount: count,
    curlExitCode: 0,
    timedOut: false,
  }
}

function nonceUrl(host, route, purpose) {
  const base = purpose === 'latency'
    ? `https://${host}${LATENCY_PATH}`
    : `https://${host}${DOWNLOAD_PATH}`
  const nonce = randomBytes(8).toString('hex')
  return `${base}?alaxee_${purpose}=${route}_${Date.now()}_${nonce}`
}

function getNextDownloadSampleBytes(route) {
  const previousPair = [...(state.downloadPairs ?? [])].reverse().find((pair) =>
    pair?.[route]?.success && Number.isFinite(pair[route].throughputMbps),
  )
  return getRecommendedDownloadSampleBytes(previousPair?.[route]?.throughputMbps)
}

async function measureRoute(route, purpose, generation = sessionGeneration, downloadHost = DOWNLOAD_HOST) {
  if (!isCurrentSession(generation)) return null
  const isEdge = route === 'edgeTunnelSmart'
  const host = purpose === 'latency' ? LATENCY_HOST : downloadHost
  const proxyPort = isEdge ? SIDECAR_PROXY_PORT : MAIN_PROXY_PORT
  const before = isEdge ? await getRuleCount(host) : null
  if (!isCurrentSession(generation)) return null
  const url = nonceUrl(host, route, purpose)
  let sampleBytes = purpose === 'download' ? getNextDownloadSampleBytes(route) : 0
  let streamCount = DOWNLOAD_STREAM_COUNT
  const attempts = []
  const executeSample = async () => {
    const startedAt = Date.now()
    const sample = await runCurl(proxyPort, url, purpose, sampleBytes, streamCount)
    attempts.push({
      streamCount,
      bytesPerStream: sampleBytes,
      durationMs: Date.now() - startedAt,
      failureClass: sample.success ? null : (sample.failureClass ?? 'download_stream_failed'),
      failedStreamCount: Number.isSafeInteger(sample.failedStreamCount) ? sample.failedStreamCount : 0,
    })
    return sample
  }
  let result = await executeSample()
  if (!isCurrentSession(generation)) return null

  // Shrink every timed-out parallel sample, including the first-ever baseline.
  // If all four streams still time out at the minimum size, try one independent
  // range request so a single slow connection cannot discard every usable sample.
  while (purpose === 'download' && !result.success && result.failureClass === 'timeout') {
    const retryBytes = getDownloadRetrySampleBytes(sampleBytes)
    if (retryBytes === null) break
    sampleBytes = retryBytes
    result = await executeSample()
    if (!isCurrentSession(generation)) return null
  }
  if (purpose === 'download' && !result.success && result.failureClass === 'timeout' && streamCount > 1) {
    streamCount = 1
    sampleBytes = DOWNLOAD_MIN_SAMPLE_BYTES
    result = await executeSample()
    if (!isCurrentSession(generation)) return null
  }

  let routeVerified = !isEdge
  if (isEdge) {
    const after = await getRuleCount(host)
    if (!isCurrentSession(generation)) return null
    routeVerified = before !== null && after !== null && after > before
  }
  const sampledAt = Date.now()
  const valid = result.success && routeVerified
  const error = !result.success ? result.failureClass : (!routeVerified ? 'smart_route_not_verified' : null)
  if (purpose === 'download') {
    state.lastMeasurement = {
      purpose,
      route,
      targetHost: host,
      streamCount,
      bytesPerStream: sampleBytes,
      sampleBytes: valid ? sampleBytes * streamCount : null,
      attemptCount: attempts.length,
      attempts,
      failureClass: error,
      sampledAt,
    }
  }
  return {
    success: valid,
    routeVerified,
    sampledAt,
    targetHost: purpose === 'download' ? host : null,
    streamCount: purpose === 'download' ? streamCount : null,
    ttfbMs: valid && purpose === 'latency' ? result.ttfbMs : null,
    connectionSetupMs: valid && purpose === 'latency' ? result.connectionSetupMs : null,
    responseWaitMs: valid && purpose === 'latency' ? result.responseWaitMs : null,
    throughputMbps: valid && purpose === 'download' ? result.throughputMbps : null,
    transferMs: valid && purpose === 'download' ? result.transferMs : null,
    sampleBytes: valid && purpose === 'download' ? sampleBytes * streamCount : null,
    responseBytes: valid ? result.responseBytes : null,
    error,
  }
}

async function waitForSidecarReady(child, controllerPort) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) throw new Error('sidecar_exited_before_ready')
    const [proxyReady, controllerReady] = await Promise.all([
      probeTcp(SIDECAR_PROXY_PORT, 350),
      probeTcp(controllerPort, 350),
    ])
    if (proxyReady && controllerReady) {
      const version = await requestControllerVersion(controllerPort, runtime.controllerSecret).catch(() => null)
      if (version?.version) return version
    }
    await delay(300)
  }
  throw new Error('sidecar_start_timeout')
}

async function requestControllerVersion(port, secret) {
  const response = await fetch(`http://${AGENT_HOST}:${port}/version`, {
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(1500),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('controller_not_ready')
  return response.json()
}

function probeMihomoCoreVersion(candidate) {
  return new Promise((resolve, reject) => {
    if (!candidate?.pipePath) {
      reject(new Error('mihomo_ipc_path_unavailable'))
      return
    }
    const request = requestHttp({
      socketPath: candidate.pipePath,
      path: '/version',
      method: 'GET',
      headers: { Host: 'localhost', Accept: 'application/json' },
      timeout: 1800,
    }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => {
        if (body.length + chunk.length > 16 * 1024) {
          request.destroy(new Error('mihomo_version_response_too_large'))
          return
        }
        body += chunk
      })
      response.on('end', () => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error('mihomo_version_unavailable'))
          return
        }
        try {
          const payload = JSON.parse(body)
          if (typeof payload?.version !== 'string' || !payload.version.trim()) {
            reject(new Error('mihomo_version_invalid'))
            return
          }
          resolve({ ...candidate, version: payload.version })
        } catch {
          reject(new Error('mihomo_version_invalid'))
        }
      })
    })
    request.on('timeout', () => request.destroy(new Error('mihomo_version_timeout')))
    request.on('error', reject)
    request.end()
  })
}

async function findUniqueActiveSmartCore(candidates) {
  const smartCandidates = candidates.filter((candidate) => String(candidate.name).toLowerCase() === 'mihomo-smart.exe')
  const verified = (await Promise.all(smartCandidates.map(async (candidate) => {
    try {
      return await probeMihomoCoreVersion(candidate)
    } catch {
      return null
    }
  }))).filter(Boolean)
  return selectUniqueActiveCoreCandidate(verified)
}

async function startSidecar() {
  if (process.platform !== 'win32') throw new Error('windows_only')
  setStartupStage('discovering_core')
  const candidates = await discoverCoreProcesses()
  setStartupStage('verifying_vps_proxy')
  const mainCore = await findUniqueActiveSmartCore(candidates)
  if (!Number.isInteger(mainCore.processId) || mainCore.processId <= 0) throw new Error('active_mihomo_pid_unavailable')
  if (!(await probeTcp(MAIN_PROXY_PORT, 800))) throw new Error('vps_proxy_port_not_ready')

  setStartupStage('reading_profile')
  const profileStore = await inspectPortableProfileStore(mainCore.portableDataDir)
  if (profileStore.state !== 'available') throw new Error('portable_profile_inventory_unavailable')
  const currentProfile = profileStore.profiles.filter((profile) => profile.isCurrent)
  if (currentProfile.length !== 1 || currentProfile[0].localName !== 'Alaxee VPS') {
    throw new Error('alaxee_vps_must_remain_current_profile')
  }

  setStartupStage('locating_sidecar_resources')
  const sidecar = await findSavedSidecar(mainCore.portableDataDir)
  const portableRoot = path.dirname(mainCore.portableDataDir)
  const coreExecutable = path.join(portableRoot, 'resources', 'sidecar', 'mihomo-smart.exe')
  await access(coreExecutable)

  setStartupStage('checking_sidecar_ports')
  for (const port of [SIDECAR_PROXY_PORT, SIDECAR_DNS_PORT]) {
    if ((await probeTcp(port, 250)) || !(await probeUdpPortAvailable(port))) {
      throw new Error('sidecar_required_port_already_in_use')
    }
  }
  setStartupStage('preparing_sidecar_config')
  const controllerPort = await findAvailableControllerPort()
  const controllerSecret = randomBytes(32).toString('hex')
  const originalConfig = await readFile(sidecar.configPath, 'utf8')
  const temporaryConfig = buildSidecarConfig(originalConfig, controllerPort, controllerSecret)
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'alaxee-network-monitor-'))
  const configPath = path.join(tempDirectory, 'config.yaml')
  await writeFile(configPath, temporaryConfig, { encoding: 'utf8', mode: 0o600 })

  setStartupStage('validating_sidecar_config')
  try {
    await execFileAsync(coreExecutable, ['-t', '-d', sidecar.workDirectory, '-f', configPath], {
      cwd: sidecar.directory,
      windowsHide: true,
      timeout: 30_000,
      maxBuffer: 256 * 1024,
    })
  } catch {
    await rm(tempDirectory, { recursive: true, force: true })
    throw new Error('sidecar_config_validation_failed')
  }

  setStartupStage('launching_sidecar')
  const child = spawn(coreExecutable, ['-d', sidecar.workDirectory, '-f', configPath], {
    cwd: sidecar.directory,
    windowsHide: true,
    stdio: 'ignore',
  })
  runtime = {
    child,
    sidecar,
    configPath,
    tempDirectory,
    controllerPort,
    controllerSecret,
    mainCoreIdentity: {
      name: mainCore.name,
      processId: mainCore.processId,
      pipePath: mainCore.pipePath,
      version: mainCore.version,
    },
    portableDataDir: mainCore.portableDataDir,
    sidecarPid: null,
    currentProfile: 'Alaxee VPS',
  }
  runtime.sidecarPid = child.pid ?? null
  child.once('exit', (code, signal) => {
    if (runtime?.child === child && state.sessionActive) {
      state.sessionActive = false
      state.sidecarReady = false
      clearTimeout(tickTimer)
      tickTimer = null
      state.lastError = code === 0 ? 'sidecar_stopped' : (signal ? 'sidecar_terminated' : 'sidecar_exited')
    }
  })
  child.once('error', () => {
    if (runtime?.child === child && state.sessionActive) {
      state.sidecarReady = false
      state.lastError = 'sidecar_process_error'
    }
  })

  try {
    setStartupStage('waiting_for_sidecar')
    await waitForSidecarReady(child, controllerPort)
    setStartupStage('verifying_smart_routes')
    const rules = await requestControllerJson('/rules')
    for (const host of [LATENCY_HOST, ...DOWNLOAD_HOSTS]) {
      const rule = getInjectedRule(rules, host)
      if (!rule || getRuleHitCount(rule) === null) throw new Error('injected_smart_rule_not_ready')
    }
    state.sidecarReady = true
    state.lastError = null
    setStartupStage('ready')
    return runtime
  } catch (error) {
    await stopSidecar()
    throw error
  }
}

async function stopSidecar() {
  const current = runtime
  state.sidecarReady = false
  if (!current) return

  if (current.child.exitCode === null && current.child.signalCode === null) {
    try { current.child.kill() } catch {}
    const exitState = await new Promise((resolve) => {
      const timer = setTimeout(() => finish(false), 8000)
      const onExit = () => finish(true)
      function finish(exited) {
        clearTimeout(timer)
        current.child.removeListener('exit', onExit)
        resolve(exited)
      }
      current.child.once('exit', onExit)
      if (current.child.exitCode !== null || current.child.signalCode !== null) finish(true)
    })
    if (!exitState && current.child.exitCode === null && current.child.signalCode === null) {
      runtime = current
      state.lastError = 'sidecar_stop_unconfirmed'
      throw new Error('sidecar_stop_unconfirmed')
    }
  }

  runtime = null
  await rm(current.tempDirectory, { recursive: true, force: true }).catch(() => {})
  state.sidecarReady = false
}

async function verifyMainRouteStillVps() {
  const expectedCore = runtime?.mainCoreIdentity
  if (!expectedCore?.processId || !expectedCore?.pipePath || !expectedCore?.version || !runtime?.portableDataDir) {
    throw new Error('vps_core_identity_unavailable')
  }

  let observedCore
  try {
    // Windows may return EPERM for process.kill(pid, 0) when the Agent lacks
    // rights to open another user's/elevated Core process. Revalidate the exact
    // named-pipe endpoint and version captured at startup instead.
    observedCore = await probeMihomoCoreVersion(expectedCore)
  } catch {
    throw new Error('vps_core_restarted_or_stopped')
  }
  if (!matchesMihomoCoreIdentity(expectedCore, observedCore)) {
    throw new Error('vps_core_restarted_or_stopped')
  }

  const profileStore = await inspectPortableProfileStore(runtime.portableDataDir)
  const currentProfiles = profileStore.state === 'available'
    ? profileStore.profiles.filter((profile) => profile.isCurrent)
    : []
  if (currentProfiles.length !== 1 || currentProfiles[0].localName !== 'Alaxee VPS') {
    throw new Error('vps_profile_or_core_changed')
  }
  if (!(await probeTcp(MAIN_PROXY_PORT, 700))) throw new Error('vps_proxy_port_not_ready')
}

function pushSample(target, sample, maximum = 5) {
  target.push(sample)
  while (target.length > maximum) target.shift()
}

async function runLatencyCycle(generation) {
  if (!isCurrentSession(generation)) return
  const order = cycleIndex % 2 === 0 ? ['vpsVless', 'edgeTunnelSmart'] : ['edgeTunnelSmart', 'vpsVless']
  cycleIndex += 1
  for (const route of order) {
    if (!isCurrentSession(generation)) break
    try {
      const sample = await measureRoute(route, 'latency', generation)
      if (!isCurrentSession(generation) || !sample) return
      pushSample(state.latencySamples[route], sample)
      if (!sample.success) state.lastError = sample.error
    } catch (error) {
      if (!isCurrentSession(generation)) return
      pushSample(state.latencySamples[route], {
        success: false, routeVerified: route !== 'edgeTunnelSmart', sampledAt: Date.now(),
        ttfbMs: null, throughputMbps: null, responseBytes: null, error: safeErrorCode(error),
      })
      state.lastError = safeErrorCode(error)
    }
    await delay(250)
  }
}

async function runDownloadCycle(generation) {
  if (!isCurrentSession(generation)) return { status: 'cancelled' }
  let activity
  try {
    activity = await checkNetworkActivity()
  } catch (error) {
    if (!isCurrentSession(generation)) return { status: 'cancelled' }
    state.lastError = safeErrorCode(error)
    return { status: 'paused' }
  }
  if (!isCurrentSession(generation)) return { status: 'cancelled' }
  state.traffic = activity
  if (!activity.available || activity.state !== 'safe') {
    state.lastError = activity.state === 'busy' ? null : 'download_test_paused_network_activity_unknown'
    return { status: 'paused' }
  }

  const order = cycleIndex % 2 === 0 ? ['vpsVless', 'edgeTunnelSmart'] : ['edgeTunnelSmart', 'vpsVless']
  let lastFailure = null
  for (const downloadHost of DOWNLOAD_HOSTS) {
    const roundSamples = {}
    let pairedSuccess = true
    for (const route of order) {
      if (!isCurrentSession(generation)) return { status: 'cancelled' }
      try {
        const sample = await measureRoute(route, 'download', generation, downloadHost)
        if (!isCurrentSession(generation) || !sample) return { status: 'cancelled' }
        roundSamples[route] = sample
        if (!sample.success) {
          state.lastError = sample.error
          lastFailure = sample.error
          pairedSuccess = false
        }
      } catch (error) {
        if (!isCurrentSession(generation)) return { status: 'cancelled' }
        const failure = safeErrorCode(error)
        roundSamples[route] = {
          success: false, routeVerified: route !== 'edgeTunnelSmart', sampledAt: Date.now(),
          targetHost: downloadHost, ttfbMs: null, throughputMbps: null,
          responseBytes: null, error: failure,
        }
        state.lastError = failure
        lastFailure = failure
        pairedSuccess = false
      }
      await delay(350)
    }

    const vpsSample = roundSamples.vpsVless
    const cloudflareSample = roundSamples.edgeTunnelSmart
    if (isCurrentSession(generation) && pairedSuccess && vpsSample?.success && cloudflareSample?.success) {
      state.downloadPairs = [...(state.downloadPairs ?? []), {
        sampledAt: Math.max(vpsSample.sampledAt, cloudflareSample.sampledAt),
        targetHost: downloadHost,
        vpsVless: vpsSample,
        edgeTunnelSmart: cloudflareSample,
      }].slice(-3)
      state.lastError = null
      return { status: 'success', targetHost: downloadHost }
    }
  }
  if (isCurrentSession(generation) && lastFailure) state.lastError = lastFailure
  return { status: 'failed', error: lastFailure }
}

async function monitorTick(generation = sessionGeneration) {
  if (tickInFlight || !isCurrentSession(generation)) return
  tickInFlight = true
  const currentTask = (async () => {
    try {
      try {
        await verifyMainRouteStillVps()
      } catch (error) {
        if (!isCurrentSession(generation)) return
        state.lastError = safeErrorCode(error)
        try { await stopSession('route_guard', { fromMonitorTick: true }) }
        catch { state.lastError = 'sidecar_stop_unconfirmed' }
        return
      }
      if (!isCurrentSession(generation)) return
      await runLatencyCycle(generation)
      if (isCurrentSession(generation) && Date.now() >= nextDownloadAt) {
        const result = await runDownloadCycle(generation)
        if (isCurrentSession(generation)) {
          if (result?.status === 'success') {
            downloadFailureCount = 0
            nextDownloadAt = Date.now() + DOWNLOAD_INTERVAL_MS
          } else if (result?.status === 'paused') {
            nextDownloadAt = Date.now() + DOWNLOAD_BUSY_RETRY_INTERVAL_MS
          } else {
            downloadFailureCount += 1
            nextDownloadAt = Date.now() + getDownloadRetryDelayMs(downloadFailureCount)
          }
        }
      }
    } finally {
      tickInFlight = false
      if (isCurrentSession(generation)) {
        clearTimeout(tickTimer)
        tickTimer = setTimeout(() => { void monitorTick(generation) }, LATENCY_INTERVAL_MS)
        tickTimer.unref?.()
      }
    }
  })()
  tickTask = currentTask
  try {
    await currentTask
  } finally {
    if (tickTask === currentTask) tickTask = null
  }
}

async function startSession() {
  state.lastHeartbeatAt = Date.now()
  if (state.sessionActive && state.sidecarReady) return
  if (state.sessionActive) await stopSession('restart')
  else if (tickTask) {
    cancelActiveMeasurementProcesses()
    await tickTask.catch(() => {})
  }
  if (runtime) await stopSidecar()
  const generation = ++sessionGeneration
  state.latencySamples = { vpsVless: [], edgeTunnelSmart: [] }
  state.downloadPairs = []
  state.lastMeasurement = null
  downloadFailureCount = 0
  state.sessionActive = true
  state.lastError = null
  setStartupStage('discovering_core')
  state.traffic = { state: 'unknown', bytesPerSecond: null }
  resetDirectionalTraffic()
  try {
    await startSidecar()
    if (!isCurrentSession(generation)) {
      await stopSidecar()
      return
    }
    startDirectionalTrafficMonitor()
    state.lastHeartbeatAt = Date.now()
    setStartupStage(null)
    nextDownloadAt = 0
    void monitorTick(generation)
  } catch (error) {
    state.sessionActive = false
    state.sidecarReady = false
    if (sessionGeneration === generation) sessionGeneration += 1
    state.lastError = safeErrorCode(error)
    setStartupStage('failed')
    await stopSidecar()
    throw error
  }
}

async function stopSession(reason = 'user', { fromMonitorTick = false } = {}) {
  setStartupStage(null)
  const pendingTick = tickTask
  sessionGeneration += 1
  state.sessionActive = false
  state.sidecarReady = false
  resetDirectionalTraffic()
  clearTimeout(tickTimer)
  tickTimer = null
  cancelActiveMeasurementProcesses()
  if (!fromMonitorTick && pendingTick) await pendingTick.catch(() => {})
  await stopSidecar()
  if (reason === 'idle') state.lastError = null
}

async function handleRequest(request, response) {
  const origin = request.headers.origin
  if (!checkHostHeader(request)) {
    jsonResponse(response, 421, { state: 'error', reason: 'invalid_host' })
    return
  }
  const url = new URL(request.url ?? '/', `http://${AGENT_HOST}:${NETWORK_AGENT_PORT}`)
  // A no-Origin health read is used only by the local launcher to verify the
  // daemon. It exposes no profile, route or measurement data.
  if (request.method === 'GET' && url.pathname === '/v1/health' && !origin) {
    jsonResponse(response, 200, { state: 'ready', version: 1 })
    return
  }
  if (request.method === 'POST' && url.pathname === '/v1/shutdown' && !origin) {
    shutdownRequested = true
    jsonResponse(response, 200, { state: 'shutting_down' })
    setImmediate(() => {
      void shutdown().then(() => process.exit(0)).catch(() => {
        state.lastError = 'sidecar_stop_unconfirmed'
      })
    })
    return
  }
  if (!isAllowedOrigin(origin)) {
    jsonResponse(response, 403, { state: 'error', reason: 'origin_not_allowed' })
    return
  }

  if (request.method === 'OPTIONS') {
    const requestedMethod = String(request.headers['access-control-request-method'] ?? '').toUpperCase()
    if (!['GET', 'POST'].includes(requestedMethod)) {
      jsonResponse(response, 405, { state: 'error', reason: 'method_not_allowed' }, origin)
      return
    }
    response.writeHead(204, {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '300',
      'cache-control': 'no-store',
      vary: 'Origin',
    })
    response.end()
    return
  }

  if (request.method === 'GET' && url.pathname === '/v1/health') {
    jsonResponse(response, 200, { state: 'ready', version: 1 }, origin)
    return
  }
  if (request.method === 'POST' && url.pathname === '/v1/session/start') {
    try {
      const body = await readRequestBody(request)
      if (body.trim() && body.trim() !== '{}') throw new Error('unexpected_request_body')
      await enqueueSessionMutation(() => {
        if (shutdownRequested) throw new Error('agent_shutting_down')
        return startSession()
      })
      jsonResponse(response, 200, buildPublicStatus(state), origin)
    } catch (error) {
      jsonResponse(response, 503, {
        state: 'error',
        reason: safeErrorCode(error),
        status: buildPublicStatus(state),
      }, origin)
    }
    return
  }
  if (request.method === 'GET' && url.pathname === '/v1/status') {
    if (state.sessionActive) state.lastHeartbeatAt = Date.now()
    jsonResponse(response, 200, buildPublicStatus(state), origin)
    return
  }
  if (request.method === 'POST' && url.pathname === '/v1/session/stop') {
    try {
      const body = await readRequestBody(request)
      if (body.trim() && body.trim() !== '{}') throw new Error('unexpected_request_body')
      await enqueueSessionMutation(() => stopSession('user'))
      jsonResponse(response, 200, buildPublicStatus(state), origin)
    } catch (error) {
      jsonResponse(response, 500, { state: 'error', reason: safeErrorCode(error) }, origin)
    }
    return
  }
  jsonResponse(response, 404, { state: 'error', reason: 'not_found' }, origin)
}

function startIdleTimer() {
  clearInterval(idleTimer)
  idleTimer = setInterval(() => {
    if (state.sessionActive && state.sidecarReady && Date.now() - state.lastHeartbeatAt > SESSION_IDLE_AFTER_MS) {
      void enqueueSessionMutation(() => stopSession('idle')).catch(() => { state.lastError = 'sidecar_stop_unconfirmed' })
    }
  }, 5000)
  idleTimer.unref?.()
}

async function startServer() {
  const existing = await probeTcp(NETWORK_AGENT_PORT, 250)
  if (existing) throw new Error('network_monitor_agent_port_already_in_use')
  httpServer = createServer((request, response) => {
    void handleRequest(request, response).catch(() => {
      if (!response.headersSent) jsonResponse(response, 500, { state: 'error', reason: 'request_failed' })
      else response.destroy()
    })
  })
  httpServer.requestTimeout = 5000
  httpServer.headersTimeout = 6000
  httpServer.keepAliveTimeout = 2000
  await new Promise((resolve, reject) => {
    httpServer.once('error', reject)
    httpServer.listen(NETWORK_AGENT_PORT, AGENT_HOST, resolve)
  })
  startIdleTimer()
}

const shutdownOperation = createRetryableAsyncOperation(async () => {
  await enqueueSessionMutation(() => stopSession('shutdown'))
  clearInterval(idleTimer)
  clearTimeout(tickTimer)
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(() => resolve()))
    httpServer = null
  }
})

function shutdown() {
  shutdownRequested = true
  return shutdownOperation()
}

async function main() {
  if (process.platform !== 'win32') {
    console.error('ALAXEE_NETWORK_MONITOR_AGENT_ERROR windows_only')
    process.exitCode = 1
    return
  }
  try {
    await startServer()
    console.log('ALAXEE_NETWORK_MONITOR_AGENT_READY')
    console.log(JSON.stringify({ host: AGENT_HOST, port: NETWORK_AGENT_PORT, sidecarStartsOnDemand: true, cloudSync: false }))
  } catch (error) {
    console.error(`ALAXEE_NETWORK_MONITOR_AGENT_ERROR ${safeErrorCode(error)}`)
    process.exitCode = 1
  }
}

function handleShutdownSignal() {
  void shutdown().then(
    () => { process.exitCode = 0 },
    (error) => {
      state.lastError = safeErrorCode(error)
      process.exitCode = 1
    },
  )
}

process.on('SIGINT', handleShutdownSignal)
process.on('SIGTERM', handleShutdownSignal)

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === pathToFileURL(SCRIPT_PATH).href) {
  void main()
}
