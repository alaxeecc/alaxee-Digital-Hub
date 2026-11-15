import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ALLOWED_ORIGINS,
  NETWORK_AGENT_PORT,
  DOWNLOAD_INTERVAL_MS,
  DOWNLOAD_BUSY_RETRY_INTERVAL_MS,
  DOWNLOAD_RETRY_BASE_INTERVAL_MS,
  DOWNLOAD_RETRY_MAX_INTERVAL_MS,
  DOWNLOAD_STREAM_COUNT,
  DOWNLOAD_HOST,
  DOWNLOAD_HOSTS,
  DOWNLOAD_MAX_SAMPLE_BYTES,
  DOWNLOAD_MIN_SAMPLE_BYTES,
  DOWNLOAD_SAMPLE_BYTES,
  DOWNLOAD_STALE_AFTER_MS,
  getRecommendedDownloadSampleBytes,
  getDownloadRetrySampleBytes,
  getDownloadRetryDelayMs,
  buildPublicStatus,
  buildSidecarConfig,
  calculateDirectionalTraffic,
  createRetryableAsyncOperation,
  aggregateParallelDownloadSamples,
  aggregateSingleDownloadSample,
  getFreshness,
  getInjectedRule,
  getRecommendation,
  getRuleHitCount,
  isAllowedOrigin,
  median,
  parseCurlResult,
  selectUniqueActiveCoreCandidate,
  matchesMihomoCoreIdentity,
} from '../scripts/network-monitor/agent-core.mjs'

test('retryable async operations coalesce concurrent calls and retry only after rejection', async () => {
  let attempts = 0
  let shutdownRequested = false
  const operation = createRetryableAsyncOperation(async () => {
    attempts += 1
    if (attempts === 1) throw new Error('sidecar_stop_unconfirmed')
    return 'stopped'
  })
  const shutdown = () => {
    shutdownRequested = true
    return operation()
  }
  const startSession = () => {
    if (shutdownRequested) throw new Error('agent_shutting_down')
  }

  const first = shutdown()
  const concurrent = shutdown()
  assert.strictEqual(concurrent, first, 'concurrent shutdown requests share one in-flight operation')
  assert.throws(startSession, /agent_shutting_down/)
  await assert.rejects(first, /sidecar_stop_unconfirmed/)
  assert.equal(shutdownRequested, true, 'a failed cleanup attempt must not reopen the start gate')
  assert.equal(attempts, 1)

  const retry = shutdown()
  const concurrentRetry = shutdown()
  assert.notStrictEqual(retry, first, 'a rejected operation must be retryable')
  assert.strictEqual(concurrentRetry, retry, 'concurrent retries must still be coalesced')
  assert.equal(await retry, 'stopped')
  assert.equal(attempts, 2)
  assert.strictEqual(shutdown(), retry, 'a completed shutdown remains idempotent')
  assert.equal(attempts, 2)
})


const baseConfig = `mixed-port: 17890
allow-lan: false
bind-address: 127.0.0.1
tun:
  enable: false
  auto-route: false
rules:
  - 'MATCH,DIRECT'
proxy-groups:
  - name: ♻️ 自动选择(Smart Group)
    type: smart
`

test('uses four parallel streams and adapts each stream payload within a strict cap', () => {
  assert.equal(DOWNLOAD_STREAM_COUNT, 4)
  assert.equal(DOWNLOAD_SAMPLE_BYTES, 256 * 1024)
  assert.equal(DOWNLOAD_MIN_SAMPLE_BYTES, 64 * 1024)
  assert.equal(DOWNLOAD_MAX_SAMPLE_BYTES, 2 * 1024 * 1024)
  assert.deepEqual(DOWNLOAD_HOSTS, [DOWNLOAD_HOST, 'was1-vin.speedtest.network.ovh.net'])
  assert.equal(DOWNLOAD_INTERVAL_MS, 15 * 60 * 1000)
  assert.equal(DOWNLOAD_STALE_AFTER_MS, 20 * 60 * 1000)
  assert.equal(getRecommendedDownloadSampleBytes(null), DOWNLOAD_SAMPLE_BYTES)
  assert.equal(getRecommendedDownloadSampleBytes(20), DOWNLOAD_SAMPLE_BYTES)
  assert.equal(getRecommendedDownloadSampleBytes(100), 3 * DOWNLOAD_SAMPLE_BYTES)
  assert.equal(getRecommendedDownloadSampleBytes(400), DOWNLOAD_MAX_SAMPLE_BYTES)
  assert.equal(getRecommendedDownloadSampleBytes(547), DOWNLOAD_MAX_SAMPLE_BYTES)
  assert.equal(getRecommendedDownloadSampleBytes(1000), DOWNLOAD_MAX_SAMPLE_BYTES)
  assert.equal(getRecommendedDownloadSampleBytes(0), DOWNLOAD_SAMPLE_BYTES)
})

test('download timeouts progressively reduce every baseline and adaptive sample to a 64 KiB floor', () => {
  const sequence = []
  let current = DOWNLOAD_MAX_SAMPLE_BYTES
  while (current !== null) {
    sequence.push(current)
    current = getDownloadRetrySampleBytes(current)
  }
  assert.deepEqual(sequence, [
    2 * 1024 * 1024,
    1024 * 1024,
    512 * 1024,
    256 * 1024,
    128 * 1024,
    64 * 1024,
  ])
  assert.equal(getDownloadRetrySampleBytes(DOWNLOAD_SAMPLE_BYTES), 128 * 1024)
  assert.equal(getDownloadRetrySampleBytes(DOWNLOAD_MIN_SAMPLE_BYTES), null)
  assert.equal(getDownloadRetrySampleBytes(0), null)
  assert.equal(getDownloadRetrySampleBytes(12345), null)
})

test('public status exposes only the latest sanitized download attempt diagnostics', () => {
  const lastMeasurement = {
    purpose: 'download',
    route: 'vpsVless',
    targetHost: 'pdx1-hil.speedtest.network.ovh.net',
    streamCount: 1,
    bytesPerStream: 65536,
    sampleBytes: 65536,
    attemptCount: 4,
    attempts: [{ streamCount: 4, bytesPerStream: 262144, durationMs: 8000, failureClass: 'timeout', failedStreamCount: 1 }],
    failureClass: 'timeout',
    sampledAt: 1_000,
  }
  const startupStageStartedAt = 900
  const status = buildPublicStatus({
    sessionActive: true,
    sidecarReady: false,
    startupStage: 'waiting_for_sidecar',
    startupStageStartedAt,
    latencySamples: { vpsVless: [], edgeTunnelSmart: [] },
    downloadPairs: [],
    traffic: { available: true, state: 'busy', bytesPerSecond: 900_000 },
    directionalTraffic: {},
    lastError: 'timeout',
    lastMeasurement,
  }, 1_000)
  assert.deepEqual(status.lastMeasurement, lastMeasurement)
  assert.equal(status.startupStage, 'waiting_for_sidecar')
  assert.equal(status.startupStageStartedAt, startupStageStartedAt)
  assert.deepEqual(status.networkActivity, { available: true, state: 'busy', bytesPerSecond: 900_000 })
})

test('single-stream download fallback calculates body throughput and rejects invalid samples', () => {
  const sample = { success: true, ttfbMs: 125, totalMs: 375, responseBytes: 65536 }
  assert.deepEqual(
    aggregateSingleDownloadSample(sample),
    { ...sample, success: true, failureClass: null, transferMs: 250, throughputMbps: 2.1 },
  )
  assert.deepEqual(
    aggregateSingleDownloadSample({ success: false, failureClass: 'timeout' }),
    { success: false, failureClass: 'timeout' },
  )
  assert.equal(aggregateSingleDownloadSample({ success: true, ttfbMs: 500, totalMs: 500, responseBytes: 100 }).failureClass, 'download_metrics_invalid')
})

test('download failures use bounded exponential retry and busy-network cooldown', () => {
  assert.equal(DOWNLOAD_BUSY_RETRY_INTERVAL_MS, 60_000)
  assert.equal(DOWNLOAD_RETRY_BASE_INTERVAL_MS, 30_000)
  assert.equal(DOWNLOAD_RETRY_MAX_INTERVAL_MS, 5 * 60_000)
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 100].map(getDownloadRetryDelayMs),
    [30_000, 60_000, 120_000, 240_000, 300_000, 300_000, 300_000],
  )
  assert.equal(getDownloadRetryDelayMs(0), 30_000)
  assert.equal(getDownloadRetryDelayMs(Number.NaN), 30_000)
})

test('selects one verified live Smart Core by PID and prefers its direct IPC path', () => {
  const fromLog = {
    name: 'mihomo-smart.exe',
    processId: 12260,
    pipePath: 'old-log-pipe',
    sourceRank: 1,
    lastWriteUtc: '2026-11-13T08:00:00.000Z',
  }
  const fromProcess = {
    name: 'mihomo-smart.exe',
    processId: 12260,
    pipePath: 'current-process-pipe',
    sourceRank: 0,
    lastWriteUtc: '',
  }
  assert.equal(selectUniqueActiveCoreCandidate([fromLog, fromProcess]), fromProcess)
})

test('rejects zero or multiple verified live Smart Core processes', () => {
  assert.throws(() => selectUniqueActiveCoreCandidate([]), /active_mihomo_core_unavailable/)
  assert.throws(() => selectUniqueActiveCoreCandidate([
    { name: 'mihomo-smart.exe', processId: 12260, pipePath: 'pipe-a' },
    { name: 'mihomo-smart.exe', processId: 18888, pipePath: 'pipe-b' },
  ]), /active_mihomo_core_not_unique/)
  assert.throws(() => selectUniqueActiveCoreCandidate([
    { name: 'mihomo.exe', processId: 12260, pipePath: 'pipe-a' },
  ]), /active_mihomo_core_unavailable/)
})

test('revalidates the original Smart Core by PID, named pipe and version', () => {
  const originalIdentity = {
    name: 'mihomo-smart.exe',
    processId: 12260,
    pipePath: '\\\\.\\pipe\\MihomoParty\\mihomo-user-session-12260',
    version: 'alpha-smart-77af480',
  }

  assert.equal(matchesMihomoCoreIdentity(originalIdentity, { ...originalIdentity }), true)
  assert.equal(matchesMihomoCoreIdentity(originalIdentity, {
    ...originalIdentity,
    processId: 18888,
  }), false)
  assert.equal(matchesMihomoCoreIdentity(originalIdentity, {
    ...originalIdentity,
    pipePath: '\\\\.\\pipe\\MihomoParty\\mihomo-user-session-18888',
  }), false)
  assert.equal(matchesMihomoCoreIdentity(originalIdentity, {
    ...originalIdentity,
    version: 'different-core-version',
  }), false)
  assert.equal(matchesMihomoCoreIdentity(originalIdentity, {
    ...originalIdentity,
    name: 'mihomo.exe',
  }), false)
})

test('allows only exact configured ALAXEE origins', () => {
  assert.equal(isAllowedOrigin(ALLOWED_ORIGINS[0]), true)
  assert.equal(isAllowedOrigin('https://evil.example'), false)
  assert.equal(isAllowedOrigin('null'), false)
  assert.equal(isAllowedOrigin('https://feat-home-network-route-moni.alaxee-start.pages.dev.attacker.example'), false)
})

test('classifies sample freshness and rejects future timestamps', () => {
  assert.equal(getFreshness(90_000, 30_000, 100_000), 'fresh')
  assert.equal(getFreshness(60_000, 30_000, 100_000), 'stale')
  assert.equal(getFreshness(110_000, 30_000, 100_000), 'unknown')
  assert.equal(getFreshness(null, 30_000, 100_000), 'unknown')
})

test('calculates medians from successful numeric samples only', () => {
  assert.equal(median([4, 1, 3, null, Number.NaN]), 3)
  assert.equal(median([1, 3]), 2)
  assert.equal(median([]), null)
})

test('injects only fixed host rules and a loopback-only controller', () => {
  const generated = buildSidecarConfig(baseConfig, 18123, 'a'.repeat(64))
  assert.match(generated, /external-controller: '127\.0\.0\.1:18123'/)
  assert.match(generated, /DOMAIN,www\.cloudflare\.com,♻️ 自动选择\(Smart Group\)/)
  assert.match(generated, /DOMAIN,pdx1-hil\.speedtest\.network\.ovh\.net,♻️ 自动选择\(Smart Group\)/)
  assert.match(generated, /DOMAIN,was1-vin\.speedtest\.network\.ovh\.net,♻️ 自动选择\(Smart Group\)/)
  assert.match(generated, /mode: rule/)
  assert.match(generated, /allow-lan: false/)
  assert.throws(() => buildSidecarConfig(baseConfig.replace('allow-lan: false', 'allow-lan: true'), 18123, 'a'.repeat(64)), /lan_exposure/)
  assert.throws(() => buildSidecarConfig(baseConfig, 18123, 'short'), /secret_invalid/)
})

test('matches the exact injected Mihomo DOMAIN rule and hit counter', () => {
  const rule = { type: 'DOMAIN', payload: 'www.cloudflare.com', proxy: '♻️ 自动选择(Smart Group)', extra: { hitCount: 4 } }
  assert.equal(getInjectedRule({ rules: [rule] }, 'www.cloudflare.com'), rule)
  assert.equal(getInjectedRule({ rules: [rule] }, 'pdx1-hil.speedtest.network.ovh.net'), null)
  const backupRule = { ...rule, payload: 'was1-vin.speedtest.network.ovh.net' }
  assert.equal(getInjectedRule({ rules: [backupRule] }, 'was1-vin.speedtest.network.ovh.net'), backupRule)
  assert.equal(getRuleHitCount(rule), 4)
  assert.equal(getRuleHitCount({ extra: {} }), null)
})

test('separates HTTPS connection setup, response wait and download body transfer time', () => {
  const latency = parseCurlResult('200|0.45|1.25|1.30|214', 'latency')
  assert.deepEqual(latency, {
    success: true, failureClass: null, httpStatusCode: 200,
    connectionSetupMs: 450, ttfbMs: 1250, responseWaitMs: 800,
    totalMs: 1300, transferMs: 50, responseBytes: 214, throughputMbps: null,
  })

  const bytes = DOWNLOAD_SAMPLE_BYTES
  const parsed = parseCurlResult(`206|1.20|1.25|1.30|${bytes}`, 'download', bytes)
  assert.equal(parsed.success, true)
  assert.equal(parsed.connectionSetupMs, 1200)
  assert.equal(parsed.ttfbMs, 1250)
  assert.equal(parsed.transferMs, 50)
  assert.equal(parsed.throughputMbps, 167.77)
  assert.notEqual(parsed.throughputMbps, Number(((bytes * 8) / 1.3 / 1_000_000).toFixed(2)))

  assert.equal(parseCurlResult(`206|1.30|1.25|1.40|${bytes}`, 'download', bytes).failureClass, 'curl_metrics_invalid')
  assert.equal(parseCurlResult(`206|0.20|1.00|1.00|${bytes}`, 'download', bytes).failureClass, 'download_transfer_duration_invalid')
  assert.equal(parseCurlResult(`206|0.20|1.00|1.30|${bytes - 1}`, 'download', bytes).failureClass, 'range_response_size_mismatch')
  assert.equal(parseCurlResult('200|x|1|1.1|10', 'latency').success, false)
})

test('aggregates four parallel range streams over their shared body-transfer window', () => {
  const bytes = 2 * 1024 * 1024
  const samples = [
    { success: true, requestStartedAtMs: 0, ttfbMs: 100, totalMs: 300, responseBytes: bytes },
    { success: true, requestStartedAtMs: 1, ttfbMs: 101, totalMs: 301, responseBytes: bytes },
    { success: true, requestStartedAtMs: 2, ttfbMs: 99, totalMs: 299, responseBytes: bytes },
    { success: true, requestStartedAtMs: 3, ttfbMs: 102, totalMs: 302, responseBytes: bytes },
  ]
  const aggregate = aggregateParallelDownloadSamples(samples)
  assert.equal(aggregate.success, true)
  assert.equal(aggregate.responseBytes, bytes * DOWNLOAD_STREAM_COUNT)
  assert.equal(aggregate.transferMs, 204)
  assert.equal(aggregate.throughputMbps, 328.97)
  assert.equal(aggregateParallelDownloadSamples(samples.slice(0, 3)).failureClass, 'download_stream_count_mismatch')
  assert.equal(aggregateParallelDownloadSamples(samples.map((sample, index) =>
    index === 2 ? { ...sample, totalMs: sample.ttfbMs } : sample,
  )).failureClass, 'download_metrics_invalid')
})

test('recommendation requires fresh paired latency and throughput and avoids stale winners', () => {
  const now = 100_000
  const metrics = {
    latency: {
      vpsVless: { valueMs: 1500, sampledAt: 95_000, freshness: 'fresh' },
      edgeTunnelSmart: { valueMs: 1100, sampledAt: 96_000, freshness: 'fresh' },
    },
    download: {
      vpsVless: { valueMbps: 2.5, sampledAt: 90_000, freshness: 'fresh' },
      edgeTunnelSmart: { valueMbps: 35, sampledAt: 91_000, freshness: 'fresh' },
    },
  }
  assert.equal(getRecommendation(metrics, now).route, 'edgeTunnelSmart')
  metrics.download.edgeTunnelSmart.valueMbps = 1.0
  assert.equal(getRecommendation(metrics, now).route, 'vpsVless')
  metrics.download.edgeTunnelSmart.valueMbps = 2.5
  metrics.download.vpsVless.valueMbps = 2.5
  assert.equal(getRecommendation(metrics, now).route, 'edgeTunnelSmart')
  metrics.download.edgeTunnelSmart.freshness = 'stale'
  assert.equal(getRecommendation(metrics, now).route, 'unknown')
})

test('rejects unpaired download samples even when both are individually fresh', () => {
  const now = 500_000
  const metrics = {
    latency: {
      vpsVless: { valueMs: 150, sampledAt: 499_000, freshness: 'fresh' },
      edgeTunnelSmart: { valueMs: 170, sampledAt: 499_000, freshness: 'fresh' },
    },
    download: {
      vpsVless: { valueMbps: 20, sampledAt: 300_000, freshness: 'fresh' },
      edgeTunnelSmart: { valueMbps: 30, sampledAt: 450_000, freshness: 'fresh' },
    },
  }
  assert.equal(getRecommendation(metrics, now).reason, 'download_samples_not_paired')
})

test('public status exposes only route metrics and freshness, not local paths or secrets', () => {
  const status = buildPublicStatus({
    sessionActive: true,
    sidecarReady: true,
    lastError: null,
    traffic: { state: 'safe', bytesPerSecond: 100 },
    latencySamples: {
      vpsVless: [{ success: true, sampledAt: 90_000, ttfbMs: 1500, connectionSetupMs: 900, responseWaitMs: 600 }],
      edgeTunnelSmart: [{ success: true, sampledAt: 91_000, ttfbMs: 1100, connectionSetupMs: 500, responseWaitMs: 600 }],
    },
    downloadPairs: [{
      sampledAt: 91_000,
      vpsVless: { success: true, sampledAt: 90_000, throughputMbps: 2.5 },
      edgeTunnelSmart: { success: true, sampledAt: 91_000, throughputMbps: 35 },
    }],
  }, 100_000)
  assert.equal(status.recommendation.route, 'edgeTunnelSmart')
  assert.equal(status.latency.vpsVless.connectionSetupMs, 900)
  assert.equal(status.latency.vpsVless.responseWaitMs, 600)
  assert.equal(status.latency.edgeTunnelSmart.connectionSetupMs, 500)
  assert.equal(status.latency.edgeTunnelSmart.responseWaitMs, 600)
  assert.equal(status.latencyMetric, 'HTTPS TTFB (cold connection)')
  assert.equal(JSON.stringify(status).includes('controllerSecret'), false)
  assert.equal(JSON.stringify(status).includes('127.0.0.1'), false)
  assert.equal(JSON.stringify(status).includes('UUID'), false)
})

test('uses the median of up to three fresh download samples per route', () => {
  const state = {
    sessionActive: true,
    sidecarReady: true,
    lastError: null,
    traffic: { state: 'safe', bytesPerSecond: 0 },
    latencySamples: {
      vpsVless: [{ success: true, sampledAt: 99_000, ttfbMs: 150 }],
      edgeTunnelSmart: [{ success: true, sampledAt: 99_100, ttfbMs: 170 }],
    },
    downloadPairs: [
      {
        sampledAt: 80_100,
        vpsVless: { success: true, sampledAt: 80_000, throughputMbps: 10, sampleBytes: DOWNLOAD_SAMPLE_BYTES },
        edgeTunnelSmart: { success: true, sampledAt: 80_100, throughputMbps: 8, sampleBytes: DOWNLOAD_SAMPLE_BYTES },
      },
      {
        sampledAt: 90_100,
        vpsVless: { success: true, sampledAt: 90_000, throughputMbps: 30, sampleBytes: DOWNLOAD_MAX_SAMPLE_BYTES },
        edgeTunnelSmart: { success: true, sampledAt: 90_100, throughputMbps: 9, sampleBytes: DOWNLOAD_MAX_SAMPLE_BYTES },
      },
      {
        sampledAt: 95_100,
        vpsVless: { success: true, sampledAt: 95_000, throughputMbps: 20, sampleBytes: DOWNLOAD_MAX_SAMPLE_BYTES },
        edgeTunnelSmart: { success: true, sampledAt: 95_100, throughputMbps: 10, sampleBytes: DOWNLOAD_MAX_SAMPLE_BYTES },
      },
    ],
  }
  const status = buildPublicStatus(state, 100_000)
  assert.equal(status.download.vpsVless.valueMbps, 20)
  assert.equal(status.download.vpsVless.sampleCount, 3)
  assert.equal(status.download.vpsVless.sampleBytes, DOWNLOAD_MAX_SAMPLE_BYTES)
  assert.equal(status.download.edgeTunnelSmart.sampleBytes, DOWNLOAD_MAX_SAMPLE_BYTES)
  assert.equal(status.download.edgeTunnelSmart.valueMbps, 9)
  assert.equal(status.recommendation.route, 'vpsVless')
})

test('preserves fresh paired samples while download testing is paused by busy or unknown network activity', () => {
  const state = {
    sessionActive: true, sidecarReady: true, lastError: null, traffic: { state: 'busy', bytesPerSecond: 900_000 },
    latencySamples: {
      vpsVless: [{ success: true, sampledAt: 95_000, ttfbMs: 1500 }],
      edgeTunnelSmart: [{ success: true, sampledAt: 96_000, ttfbMs: 1100 }],
    },
    downloadPairs: [{
      sampledAt: 96_000,
      vpsVless: { success: true, sampledAt: 95_000, throughputMbps: 2.5 },
      edgeTunnelSmart: { success: true, sampledAt: 96_000, throughputMbps: 35 },
    }],
  }
  const busy = buildPublicStatus(state, 100_000)
  assert.equal(busy.download.vpsVless.valueMbps, 2.5)
  assert.equal(busy.download.edgeTunnelSmart.valueMbps, 35)
  assert.equal(busy.recommendation.route, 'edgeTunnelSmart')
  state.traffic = { state: 'unknown', bytesPerSecond: null }
  const unknown = buildPublicStatus(state, 100_000)
  assert.equal(unknown.download.vpsVless.freshness, 'fresh')
  assert.equal(unknown.download.vpsVless.valueMbps, 2.5)
  assert.equal(unknown.recommendation.route, 'edgeTunnelSmart')
})


test('calculates physical adapter receive as download and send as upload', () => {
  const rates = calculateDirectionalTraffic(
    [{ interfaceIndex: 4, receivedBytes: 100_000, sentBytes: 50_000 }],
    [{ interfaceIndex: 4, receivedBytes: 160_000, sentBytes: 80_000 }],
    3000,
  )
  assert.deepEqual(rates, {
    available: true,
    uploadBytesPerSecond: 10_000,
    downloadBytesPerSecond: 20_000,
  })
})

test('sums directional rates across stable physical adapters', () => {
  const rates = calculateDirectionalTraffic(
    [
      { interfaceIndex: 4, receivedBytes: 1000, sentBytes: 2000 },
      { interfaceIndex: 8, receivedBytes: 5000, sentBytes: 7000 },
    ],
    [
      { interfaceIndex: 4, receivedBytes: 4000, sentBytes: 6000 },
      { interfaceIndex: 8, receivedBytes: 9000, sentBytes: 10000 },
    ],
    2000,
  )
  assert.deepEqual(rates, {
    available: true,
    uploadBytesPerSecond: 3500,
    downloadBytesPerSecond: 3500,
  })
  assert.equal(JSON.stringify(rates).includes('interfaceIndex'), false)
})

test('fails closed when adapter membership changes, counters reset, or samples are invalid', () => {
  const baseline = [{ interfaceIndex: 2, receivedBytes: 100, sentBytes: 200 }]
  assert.equal(calculateDirectionalTraffic(baseline, [
    { interfaceIndex: 3, receivedBytes: 120, sentBytes: 240 },
  ], 1000).available, false)
  assert.equal(calculateDirectionalTraffic(baseline, [
    { interfaceIndex: 2, receivedBytes: 90, sentBytes: 240 },
  ], 1000).available, false)
  assert.equal(calculateDirectionalTraffic(baseline, [
    { interfaceIndex: 2, receivedBytes: 120, sentBytes: 240 },
    { interfaceIndex: 2, receivedBytes: 130, sentBytes: 250 },
  ], 1000).available, false)
  assert.equal(calculateDirectionalTraffic([], [], 1000).available, false)
  assert.equal(calculateDirectionalTraffic(baseline, baseline, 0).available, false)
})

test('public status exposes directional rates only, without adapter identifiers or aggregate rate', () => {
  const status = buildPublicStatus({
    sessionActive: true,
    sidecarReady: true,
    lastError: null,
    directionalTraffic: {
      state: 'available',
      uploadBytesPerSecond: 4096,
      downloadBytesPerSecond: 8192,
      sampledAt: 99_500,
      interfaceIndex: 12,
      adapterName: 'private adapter name',
    },
    latencySamples: { vpsVless: [], edgeTunnelSmart: [] },
    downloadPairs: [],
  }, 100_000)
  assert.deepEqual(status.traffic, {
    state: 'available',
    uploadBytesPerSecond: 4096,
    downloadBytesPerSecond: 8192,
    sampledAt: 99_500,
  })
  assert.equal(JSON.stringify(status).includes('interfaceIndex'), false)
  assert.equal(JSON.stringify(status).includes('private adapter name'), false)
  assert.equal(Object.hasOwn(status.traffic, 'bytesPerSecond'), false)
})

test('Network Monitor Agent uses a new loopback port to isolate unrecoverable legacy daemons', () => {
  assert.equal(NETWORK_AGENT_PORT, 17439)
})
