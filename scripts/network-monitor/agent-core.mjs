export function createRetryableAsyncOperation(operation) {
  if (typeof operation !== 'function') throw new TypeError('operation_must_be_function')
  let currentPromise = null
  return (...args) => {
    if (currentPromise) return currentPromise
    const attempt = Promise.resolve().then(() => operation(...args))
    const trackedAttempt = attempt.catch((error) => {
      if (currentPromise === trackedAttempt) currentPromise = null
      throw error
    })
    currentPromise = trackedAttempt
    return trackedAttempt
  }
}

export const NETWORK_AGENT_PORT = 17439
export const MAIN_PROXY_PORT = 7890
export const SIDECAR_PROXY_PORT = 17890
export const SIDECAR_DNS_PORT = 18000
export const CONTROLLER_PORT_START = 18100
export const CONTROLLER_PORT_END = 18200
export const SIDECAR_CONFIG_SHA256 = '5e7cd1fbc675e7d48bf8b34b82df48ed02ca9447372d5fea3cc59c95c1a4f6de'
export const SMART_GROUP_NAME = '♻️ 自动选择(Smart Group)'
export const LATENCY_HOST = 'www.cloudflare.com'
export const LATENCY_PATH = '/cdn-cgi/trace'
export const DOWNLOAD_HOST = 'pdx1-hil.speedtest.network.ovh.net'
export const DOWNLOAD_HOSTS = Object.freeze([
  DOWNLOAD_HOST,
  'was1-vin.speedtest.network.ovh.net',
])
export const DOWNLOAD_PATH = '/files/100Mb.dat'
export const DOWNLOAD_STREAM_COUNT = 4
export const DOWNLOAD_SAMPLE_BYTES = 256 * 1024
export const DOWNLOAD_MIN_SAMPLE_BYTES = 64 * 1024
export const DOWNLOAD_MAX_SAMPLE_BYTES = 2 * 1024 * 1024
export const DOWNLOAD_TARGET_TRANSFER_MS = 250
export const LATENCY_INTERVAL_MS = 10_000
export const DOWNLOAD_INTERVAL_MS = 15 * 60 * 1000
export const DOWNLOAD_BUSY_RETRY_INTERVAL_MS = 60_000
export const DOWNLOAD_RETRY_BASE_INTERVAL_MS = 30_000
export const DOWNLOAD_RETRY_MAX_INTERVAL_MS = 5 * 60 * 1000

export function getDownloadRetryDelayMs(failureCount) {
  const count = Number.isSafeInteger(failureCount) && failureCount > 0 ? failureCount : 1
  const exponent = Math.min(count - 1, 4)
  return Math.min(DOWNLOAD_RETRY_MAX_INTERVAL_MS, DOWNLOAD_RETRY_BASE_INTERVAL_MS * 2 ** exponent)
}
export const LATENCY_STALE_AFTER_MS = 30_000
export const DOWNLOAD_STALE_AFTER_MS = 20 * 60 * 1000
export const SESSION_IDLE_AFTER_MS = 180_000
export const NETWORK_BUSY_THRESHOLD_BYTES_PER_SECOND = 512 * 1024

export const ALLOWED_ORIGINS = Object.freeze([
  'https://alaxee-start.pages.dev',
  'https://feat-home-network-route-moni.alaxee-start.pages.dev',
  'https://b6ba68c1.alaxee-start.pages.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

export function selectUniqueActiveCoreCandidate(candidates) {
  const eligible = (Array.isArray(candidates) ? candidates : []).filter((candidate) =>
    candidate &&
    String(candidate.name ?? '').toLowerCase() === 'mihomo-smart.exe' &&
    Number.isSafeInteger(Number(candidate.processId)) &&
    Number(candidate.processId) > 0 &&
    typeof candidate.pipePath === 'string' &&
    candidate.pipePath.length > 0,
  )
  const processIds = new Set(eligible.map((candidate) => Number(candidate.processId)))
  if (processIds.size === 0) throw new Error('active_mihomo_core_unavailable')
  if (processIds.size > 1) throw new Error('active_mihomo_core_not_unique')

  return eligible.sort((a, b) =>
    Number(a.sourceRank ?? 1) - Number(b.sourceRank ?? 1) ||
    String(b.lastWriteUtc ?? '').localeCompare(String(a.lastWriteUtc ?? '')),
  )[0]
}

export function matchesMihomoCoreIdentity(expected, observed) {
  return Boolean(
    expected &&
    observed &&
    String(expected.name ?? '').toLowerCase() === 'mihomo-smart.exe' &&
    String(observed.name ?? '').toLowerCase() === 'mihomo-smart.exe' &&
    Number.isSafeInteger(Number(expected.processId)) &&
    Number(expected.processId) > 0 &&
    Number(expected.processId) === Number(observed.processId) &&
    typeof expected.pipePath === 'string' &&
    expected.pipePath.length > 0 &&
    expected.pipePath === observed.pipePath &&
    typeof expected.version === 'string' &&
    expected.version.trim().length > 0 &&
    expected.version === observed.version,
  )
}

export function isAllowedOrigin(origin, allowedOrigins = ALLOWED_ORIGINS) {
  return typeof origin === 'string' && allowedOrigins.includes(origin)
}

export function getFreshness(timestamp, maxAgeMs, now = Date.now()) {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return 'unknown'
  const age = now - timestamp
  if (age < -5_000) return 'unknown'
  return age <= maxAgeMs ? 'fresh' : 'stale'
}

export function median(values) {
  const sorted = values.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b)
  if (sorted.length === 0) return null
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? Number(sorted[middle].toFixed(2))
    : Number(((sorted[middle - 1] + sorted[middle]) / 2).toFixed(2))
}

export function getRecommendedDownloadSampleBytes(previousThroughputMbps) {
  if (!Number.isFinite(previousThroughputMbps) || previousThroughputMbps <= 0) return DOWNLOAD_SAMPLE_BYTES
  const targetTotalBytes = previousThroughputMbps * 1_000_000 / 8 * (DOWNLOAD_TARGET_TRANSFER_MS / 1000)
  const targetPerStreamBytes = targetTotalBytes / DOWNLOAD_STREAM_COUNT
  const roundedBytes = Math.ceil(targetPerStreamBytes / DOWNLOAD_SAMPLE_BYTES) * DOWNLOAD_SAMPLE_BYTES
  return Math.min(DOWNLOAD_MAX_SAMPLE_BYTES, Math.max(DOWNLOAD_SAMPLE_BYTES, roundedBytes))
}

export function getDownloadRetrySampleBytes(currentBytes) {
  if (!Number.isSafeInteger(currentBytes) || currentBytes <= DOWNLOAD_MIN_SAMPLE_BYTES) return null
  const nextBytes = Math.max(
    DOWNLOAD_MIN_SAMPLE_BYTES,
    Math.floor(currentBytes / 2 / DOWNLOAD_MIN_SAMPLE_BYTES) * DOWNLOAD_MIN_SAMPLE_BYTES,
  )
  return nextBytes < currentBytes ? nextBytes : null
}

export function aggregateSingleDownloadSample(sample) {
  if (!sample || sample.success !== true) {
    return { success: false, failureClass: sample?.failureClass ?? 'download_stream_failed' }
  }
  const valid = Number.isFinite(sample.ttfbMs) && sample.ttfbMs >= 0 &&
    Number.isFinite(sample.totalMs) && sample.totalMs > sample.ttfbMs &&
    Number.isFinite(sample.responseBytes) && sample.responseBytes > 0
  if (!valid) return { success: false, failureClass: 'download_metrics_invalid' }
  const transferMs = sample.totalMs - sample.ttfbMs
  return {
    ...sample,
    success: true,
    failureClass: null,
    transferMs: Number(transferMs.toFixed(3)),
    throughputMbps: Number(((sample.responseBytes * 8) / (transferMs / 1000) / 1_000_000).toFixed(2)),
  }
}

export function aggregateParallelDownloadSamples(samples) {
  if (!Array.isArray(samples) || samples.length !== DOWNLOAD_STREAM_COUNT) {
    return { success: false, failureClass: 'download_stream_count_mismatch' }
  }
  if (samples.some((sample) => !sample || sample.success !== true)) {
    const failed = samples.find((sample) => !sample || sample.success !== true)
    return { success: false, failureClass: failed?.failureClass ?? 'download_stream_failed' }
  }

  const valid = samples.every((sample) =>
    Number.isFinite(sample.requestStartedAtMs) &&
    Number.isFinite(sample.ttfbMs) && sample.ttfbMs >= 0 &&
    Number.isFinite(sample.totalMs) && sample.totalMs > sample.ttfbMs &&
    Number.isFinite(sample.responseBytes) && sample.responseBytes > 0,
  )
  if (!valid) return { success: false, failureClass: 'download_metrics_invalid' }

  const firstBodyByteAt = Math.min(...samples.map((sample) => sample.requestStartedAtMs + sample.ttfbMs))
  const finalBodyByteAt = Math.max(...samples.map((sample) => sample.requestStartedAtMs + sample.totalMs))
  const transferMs = finalBodyByteAt - firstBodyByteAt
  const responseBytes = samples.reduce((total, sample) => total + sample.responseBytes, 0)
  if (!Number.isFinite(transferMs) || transferMs <= 0 || !Number.isSafeInteger(responseBytes)) {
    return { success: false, failureClass: 'download_transfer_duration_invalid' }
  }

  return {
    success: true,
    failureClass: null,
    responseBytes,
    transferMs: Number(transferMs.toFixed(3)),
    throughputMbps: Number(((responseBytes * 8) / (transferMs / 1000) / 1_000_000).toFixed(2)),
  }
}

export function getRecommendation({ latency, download }, now = Date.now()) {
  const routes = ['vpsVless', 'edgeTunnelSmart']
  const latencyReady = routes.every((route) =>
    latency?.[route]?.freshness === 'fresh' && Number.isFinite(latency[route].valueMs),
  )
  const downloadReady = routes.every((route) =>
    download?.[route]?.freshness === 'fresh' && Number.isFinite(download[route].valueMbps),
  )
  if (!latencyReady || !downloadReady) {
    return { route: 'unknown', reason: 'waiting_for_fresh_samples', updatedAt: null }
  }

  const vpsDownloadAt = download.vpsVless.sampledAt
  const edgeDownloadAt = download.edgeTunnelSmart.sampledAt
  if (!Number.isFinite(vpsDownloadAt) || !Number.isFinite(edgeDownloadAt) ||
      Math.abs(vpsDownloadAt - edgeDownloadAt) > 120_000) {
    return { route: 'unknown', reason: 'download_samples_not_paired', updatedAt: null }
  }

  const timestamps = routes.flatMap((route) => [latency[route].sampledAt, download[route].sampledAt])
  const newest = Math.max(...timestamps)
  const oldest = Math.min(...timestamps)
  if (timestamps.some((timestamp) => getFreshness(timestamp, DOWNLOAD_STALE_AFTER_MS, now) !== 'fresh')) {
    return { route: 'unknown', reason: 'samples_stale', updatedAt: null }
  }
  if (!Number.isFinite(oldest) || newest - oldest > DOWNLOAD_STALE_AFTER_MS) {
    return { route: 'unknown', reason: 'samples_not_from_same_window', updatedAt: null }
  }

  const vpsLatency = latency.vpsVless.valueMs
  const edgeLatency = latency.edgeTunnelSmart.valueMs
  const vpsDownload = download.vpsVless.valueMbps
  const edgeDownload = download.edgeTunnelSmart.valueMbps
  const edgeWinsDownload = edgeDownload >= vpsDownload * 1.1
  const vpsWinsDownload = vpsDownload >= edgeDownload * 1.1
  const edgeWinsLatency = edgeLatency <= vpsLatency * 0.9
  const vpsWinsLatency = vpsLatency <= edgeLatency * 0.9

  // Download throughput is the primary objective. Latency breaks a close
  // throughput tie; disagreement is surfaced to the UI instead of hiding the
  // faster-download route behind a generic split result.
  if (edgeWinsDownload) {
    return {
      route: 'edgeTunnelSmart',
      reason: vpsWinsLatency ? 'edge_download_wins_latency_tradeoff' : 'edge_download_faster',
      updatedAt: newest,
    }
  }
  if (vpsWinsDownload) {
    return {
      route: 'vpsVless',
      reason: edgeWinsLatency ? 'vps_download_wins_latency_tradeoff' : 'vps_download_faster',
      updatedAt: newest,
    }
  }
  if (edgeWinsLatency) {
    return { route: 'edgeTunnelSmart', reason: 'edge_latency_breaks_download_tie', updatedAt: newest }
  }
  if (vpsWinsLatency) {
    return { route: 'vpsVless', reason: 'vps_latency_breaks_download_tie', updatedAt: newest }
  }
  return { route: 'no_clear_winner', reason: 'within_10_percent_on_both_metrics', updatedAt: newest }
}

export function buildSidecarConfig(originalConfig, controllerPort, controllerSecret) {
  if (typeof originalConfig !== 'string' || !originalConfig.trim()) throw new Error('sidecar_config_empty')
  if (!Number.isInteger(controllerPort) || controllerPort < CONTROLLER_PORT_START || controllerPort > CONTROLLER_PORT_END) {
    throw new Error('controller_port_out_of_range')
  }
  if (typeof controllerSecret !== 'string' || !/^[a-f0-9]{64}$/i.test(controllerSecret)) {
    throw new Error('controller_secret_invalid')
  }
  if (!originalConfig.includes(SMART_GROUP_NAME)) throw new Error('smart_group_missing')
  if (!/^mixed-port:\s*17890\s*$/m.test(originalConfig)) throw new Error('sidecar_mixed_port_mismatch')
  if (!/^allow-lan:\s*false\s*$/m.test(originalConfig)) throw new Error('sidecar_lan_exposure_guard_failed')
  if (!/^bind-address:\s*['"]?127\.0\.0\.1['"]?\s*$/m.test(originalConfig)) throw new Error('sidecar_bind_address_guard_failed')
  if (!/^\s{2}enable:\s*false\s*$/m.test(originalConfig) || !/^\s{2}auto-route:\s*false\s*$/m.test(originalConfig)) {
    throw new Error('sidecar_tun_guard_failed')
  }

  const rulesMatch = /^rules:[ \t]*\r?$/m.exec(originalConfig)
  if (!rulesMatch) throw new Error('sidecar_rules_section_missing')
  const insertAt = rulesMatch.index + rulesMatch[0].length + (originalConfig[rulesMatch.index + rulesMatch[0].length] === '\n' ? 1 : 0)
  const injectedRules = [
    `  - 'DOMAIN,${LATENCY_HOST},${SMART_GROUP_NAME}'`,
    ...DOWNLOAD_HOSTS.map((host) => `  - 'DOMAIN,${host},${SMART_GROUP_NAME}'`),
  ].join('\r\n') + '\r\n'
  let result = originalConfig.slice(0, insertAt) + injectedRules + originalConfig.slice(insertAt)
  result = result.replace(/^external-controller:[^\r\n]*(?:\r?\n|$)/gm, '')
  result = result.replace(/^secret:[^\r\n]*(?:\r?\n|$)/gm, '')
  result = `external-controller: '127.0.0.1:${controllerPort}'\r\nsecret: '${controllerSecret}'\r\n` + result
  if (/^mode:\s*[^\r\n#]+/m.test(result)) result = result.replace(/^mode:\s*[^\r\n#]+/m, 'mode: rule')
  else result = `mode: rule\r\n${result}`
  return result
}

export function getInjectedRule(rulesPayload, host, smartGroup = SMART_GROUP_NAME) {
  const rules = Array.isArray(rulesPayload?.rules) ? rulesPayload.rules : []
  return rules.find((rule) =>
    String(rule?.type ?? '').toUpperCase() === 'DOMAIN' &&
    rule?.payload === host &&
    rule?.proxy === smartGroup,
  ) ?? null
}

export function getRuleHitCount(rule) {
  const value = rule?.extra?.hitCount
  return Number.isFinite(Number(value)) && value !== null ? Number(value) : null
}

export function parseCurlResult(stdout, purpose, requestedBytes = 0) {
  const parts = typeof stdout === 'string' ? stdout.trim().split('|') : []
  const invalid = {
    success: false, failureClass: 'curl_output_invalid', httpStatusCode: null,
    connectionSetupMs: null, ttfbMs: null, responseWaitMs: null,
    totalMs: null, transferMs: null, responseBytes: null, throughputMbps: null,
  }
  if (parts.length !== 5 || !/^\d{3}$/.test(parts[0])) return invalid

  const [statusText, setupText, ttfbText, totalText, bytesText] = parts
  const httpStatusCode = Number(statusText)
  const connectionSetupMs = Number(setupText) * 1000
  const ttfbMs = Number(ttfbText) * 1000
  const totalMs = Number(totalText) * 1000
  const responseBytes = Number(bytesText)
  const responseWaitMs = ttfbMs - connectionSetupMs
  const transferMs = totalMs - ttfbMs
  const expectedStatus = purpose === 'latency' ? 200 : 206
  let failureClass = null

  if (httpStatusCode !== expectedStatus) failureClass = `http_status_${httpStatusCode}`
  else if (![connectionSetupMs, ttfbMs, totalMs, responseBytes].every(Number.isFinite) ||
      connectionSetupMs < 0 || ttfbMs < connectionSetupMs || totalMs < ttfbMs || responseBytes < 0) {
    failureClass = 'curl_metrics_invalid'
  } else if (purpose === 'download' && responseBytes !== requestedBytes) {
    failureClass = 'range_response_size_mismatch'
  } else if (purpose === 'download' && transferMs <= 0) {
    failureClass = 'download_transfer_duration_invalid'
  } else if (purpose === 'latency' && responseBytes > 65_536) {
    failureClass = 'latency_response_too_large'
  }

  const success = failureClass === null
  return {
    success, failureClass, httpStatusCode,
    connectionSetupMs: Number.isFinite(connectionSetupMs) ? Number(connectionSetupMs.toFixed(2)) : null,
    ttfbMs: Number.isFinite(ttfbMs) ? Number(ttfbMs.toFixed(2)) : null,
    responseWaitMs: Number.isFinite(responseWaitMs) ? Number(responseWaitMs.toFixed(2)) : null,
    totalMs: Number.isFinite(totalMs) ? Number(totalMs.toFixed(2)) : null,
    transferMs: Number.isFinite(transferMs) && transferMs > 0 ? Number(transferMs.toFixed(3)) : null,
    responseBytes: Number.isFinite(responseBytes) ? responseBytes : null,
    throughputMbps: purpose === 'download' && success
      ? Number(((responseBytes * 8) / (transferMs / 1000) / 1_000_000).toFixed(2))
      : null,
  }
}

export function calculateDirectionalTraffic(previous, current, elapsedMs) {
  const unavailable = { available: false, uploadBytesPerSecond: null, downloadBytesPerSecond: null }
  if (!Array.isArray(previous) || !Array.isArray(current) ||
      previous.length === 0 || current.length === 0 ||
      !Number.isFinite(elapsedMs) || elapsedMs <= 0) return unavailable

  const toMap = (items) => {
    const map = new Map()
    for (const item of items) {
      const id = Number(item?.interfaceIndex)
      const received = Number(item?.receivedBytes)
      const sent = Number(item?.sentBytes)
      if (!Number.isSafeInteger(id) || id < 0 ||
          !Number.isSafeInteger(received) || received < 0 ||
          !Number.isSafeInteger(sent) || sent < 0 ||
          map.has(id)) return null
      map.set(id, { received, sent })
    }
    return map
  }

  const before = toMap(previous)
  const after = toMap(current)
  if (!before || !after || before.size !== after.size) return unavailable

  let receivedDelta = 0
  let sentDelta = 0
  for (const [id, currentCounter] of after) {
    const previousCounter = before.get(id)
    if (!previousCounter ||
        currentCounter.received < previousCounter.received ||
        currentCounter.sent < previousCounter.sent) return unavailable
    receivedDelta += currentCounter.received - previousCounter.received
    sentDelta += currentCounter.sent - previousCounter.sent
  }

  if (!Number.isSafeInteger(receivedDelta) || !Number.isSafeInteger(sentDelta)) return unavailable
  const seconds = elapsedMs / 1000
  return {
    available: true,
    uploadBytesPerSecond: Math.round(sentDelta / seconds),
    downloadBytesPerSecond: Math.round(receivedDelta / seconds),
  }
}

export function buildPublicStatus(state, now = Date.now()) {
  const latency = {}
  const download = {}
  for (const route of ['vpsVless', 'edgeTunnelSmart']) {
    const latencySamples = (state.latencySamples[route] ?? [])
      .filter((sample) => sample.success && getFreshness(sample.sampledAt, LATENCY_STALE_AFTER_MS, now) === 'fresh')
    const latestLatency = latencySamples.at(-1)
    latency[route] = {
      valueMs: latencySamples.length ? median(latencySamples.slice(-3).map((sample) => sample.ttfbMs)) : null,
      connectionSetupMs: latencySamples.length ? median(latencySamples.slice(-3).map((sample) => sample.connectionSetupMs)) : null,
      responseWaitMs: latencySamples.length ? median(latencySamples.slice(-3).map((sample) => sample.responseWaitMs)) : null,
      sampledAt: latestLatency?.sampledAt ?? null,
      freshness: latestLatency ? 'fresh' : 'stale',
      sampleCount: latencySamples.length,
    }
  }

  // Keep only complete successful Cloudflare/VPS pairs, so route medians
  // always compare the same three measurement rounds.
  const downloadPairs = state.downloadPairs ?? []
  const validPairs = downloadPairs
    .filter((pair) =>
      pair?.vpsVless?.success &&
      pair?.edgeTunnelSmart?.success &&
      Number.isFinite(pair.sampledAt) &&
      Number.isFinite(pair.vpsVless.throughputMbps) &&
      Number.isFinite(pair.edgeTunnelSmart.throughputMbps) &&
      getFreshness(pair.sampledAt, DOWNLOAD_STALE_AFTER_MS, now) === 'fresh',
    )
    .slice(-3)
  const latestPair = validPairs.at(-1)
  const previousPair = [...downloadPairs].reverse().find((pair) =>
    pair?.vpsVless?.success &&
    pair?.edgeTunnelSmart?.success &&
    Number.isFinite(pair.sampledAt),
  )
  const downloadFreshness = latestPair
    ? 'fresh'
    : previousPair ? getFreshness(previousPair.sampledAt, DOWNLOAD_STALE_AFTER_MS, now) : 'unknown'

  for (const route of ['vpsVless', 'edgeTunnelSmart']) {
    download[route] = {
      valueMbps: downloadFreshness === 'fresh'
        ? median(validPairs.map((pair) => pair[route].throughputMbps))
        : null,
      sampledAt: latestPair?.sampledAt ?? previousPair?.sampledAt ?? null,
      freshness: downloadFreshness,
      sampleCount: validPairs.length,
      sampleBytes: latestPair?.[route]?.sampleBytes ?? previousPair?.[route]?.sampleBytes ?? null,
    }
  }

  const recommendation = getRecommendation({ latency, download }, now)
  return {
    state: state.sessionActive ? (state.sidecarReady ? 'active' : 'starting') : 'disconnected',
    updatedAt: new Date(now).toISOString(),
    sidecarReady: Boolean(state.sidecarReady),
    startupStage: state.startupStage ?? null,
    startupStageStartedAt: Number.isFinite(state.startupStageStartedAt) ? state.startupStageStartedAt : null,
    latencyMetric: 'HTTPS TTFB (cold connection)',
    refreshIntervalsMs: { latency: LATENCY_INTERVAL_MS, download: DOWNLOAD_INTERVAL_MS },
    latency,
    download,
    recommendation,
    networkActivity: {
      available: state.traffic?.available === true,
      state: ['busy', 'safe'].includes(state.traffic?.state) ? state.traffic.state : 'unknown',
      bytesPerSecond: Number.isFinite(state.traffic?.bytesPerSecond) && state.traffic.bytesPerSecond >= 0
        ? state.traffic.bytesPerSecond : null,
    },
    traffic: {
      state: state.directionalTraffic?.state === 'available' ? 'available' : 'unknown',
      uploadBytesPerSecond: Number.isFinite(state.directionalTraffic?.uploadBytesPerSecond) &&
        state.directionalTraffic.uploadBytesPerSecond >= 0
        ? state.directionalTraffic.uploadBytesPerSecond : null,
      downloadBytesPerSecond: Number.isFinite(state.directionalTraffic?.downloadBytesPerSecond) &&
        state.directionalTraffic.downloadBytesPerSecond >= 0
        ? state.directionalTraffic.downloadBytesPerSecond : null,
      sampledAt: Number.isFinite(state.directionalTraffic?.sampledAt)
        ? state.directionalTraffic.sampledAt : null,
    },
    lastMeasurement: state.lastMeasurement ?? null,
    lastError: state.lastError,
  }
}
