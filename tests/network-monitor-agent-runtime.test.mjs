import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const agentPath = fileURLToPath(new URL('../scripts/network-monitor/agent.mjs', import.meta.url))
const agentSource = await readFile(agentPath, 'utf8')

test('Agent declares every runtime lifecycle function used by monitoring sessions', () => {
  for (const name of [
    'waitForSidecarReady',
    'requestControllerVersion',
    'probeMihomoCoreVersion',
    'findUniqueActiveSmartCore',
    'startSidecar',
    'stopSidecar',
    'verifyMainRouteStillVps',
  ]) {
    assert.match(
      agentSource,
      new RegExp(`(?:async )?function ${name}\\s*\\(`),
      `Agent lifecycle function ${name} must be implemented, not only called.`,
    )
  }
})

test('session start, cleanup and route guard remain wired to the lifecycle', () => {
  assert.match(agentSource, /async function startSession\s*\([\s\S]*?await startSidecar\(\)/)
  assert.match(agentSource, /async function stopSession\s*\([\s\S]*?await stopSidecar\(\)/)
  assert.match(agentSource, /async function monitorTick\s*\([\s\S]*?await verifyMainRouteStillVps\(\)/)
})

test('launcher quarantines the broken historical Agent without terminating it', async () => {
  const launcherPath = fileURLToPath(new URL('../scripts/network-monitor/start-agent.ps1', import.meta.url))
  const launcherSource = await readFile(launcherPath, 'utf8')
  assert.match(launcherSource, /agent\.legacy-e2deb275\.pid/)
  assert.match(launcherSource, /source-e2deb275/)
  assert.match(launcherSource, /17439/)
  assert.match(launcherSource, /Move-Item -LiteralPath \$pidFile -Destination \$legacyPidFile/)
  assert.doesNotMatch(launcherSource, /Stop-Process|taskkill\.exe/i)
})

test('download throughput uses four concurrent non-overlapping ranges and aggregate timing', () => {
  assert.match(agentSource, /const count = Number\.isSafeInteger\(streamCount\)[\s\S]*?Promise\.all\(Array\.from\(\{ length: count \}/)
  assert.match(agentSource, /const rangeStart = streamIndex \* requestedBytes/)
  assert.match(agentSource, /const rangeEnd = rangeStart \+ requestedBytes - 1/)
  assert.match(agentSource, /aggregateParallelDownloadSamples\(streams\)/)
  assert.match(agentSource, /child\.once\('spawn', \(\) => \{[\s\S]*?requestStartedAtMs = Number\(process\.hrtime\.bigint\(\)\)/)
})

test('download timeout recovery shrinks baseline chunks and keeps fallback route pairs on one OVH target', () => {
  assert.ok(agentSource.includes('getDownloadRetrySampleBytes'))
  assert.match(agentSource, /while \(purpose === 'download' && !result\.success && result\.failureClass === 'timeout'\)/)
  assert.match(agentSource, /for \(const downloadHost of DOWNLOAD_HOSTS\)/)
  assert.match(agentSource, /measureRoute\(route, 'download', generation, downloadHost\)/)
  assert.match(agentSource, /targetHost: downloadHost/)
  assert.match(agentSource, /for \(const host of \[LATENCY_HOST, \.\.\.DOWNLOAD_HOSTS\]\)/)
})

test('Sidecar startup reports explicit bounded phases instead of a generic wait', () => {
  for (const stage of [
    'discovering_core',
    'verifying_vps_proxy',
    'reading_profile',
    'locating_sidecar_resources',
    'checking_sidecar_ports',
    'preparing_sidecar_config',
    'validating_sidecar_config',
    'launching_sidecar',
    'waiting_for_sidecar',
    'verifying_smart_routes',
    'ready',
    'failed',
  ]) assert.ok(agentSource.includes("'"+stage+"'"), "missing startup phase "+stage)
  assert.match(agentSource, /function setStartupStage\(stage\)/)
})

test('timed out four-stream downloads fall back to one minimum-size range request', () => {
  assert.match(agentSource, /async function runCurl\(proxyPort, url, purpose, requestedBytes = DOWNLOAD_SAMPLE_BYTES, streamCount = DOWNLOAD_STREAM_COUNT\)/)
  assert.match(agentSource, /if \(count === 1\) return aggregateSingleDownloadSample\(streams\[0\]\)/)
  assert.match(agentSource, /timedOutStreamCount = failedStreams\.filter[\s\S]*?failureClass: timedOutStreamCount > 0 \? 'timeout'/)
  assert.match(agentSource, /if \(purpose === 'download' && !result\.success && result\.failureClass === 'timeout' && streamCount > 1\)[\s\S]*?streamCount = 1[\s\S]*?sampleBytes = DOWNLOAD_MIN_SAMPLE_BYTES[\s\S]*?executeSample\(\)/)
  assert.match(agentSource, /state\.lastMeasurement = \{[\s\S]*?targetHost: host[\s\S]*?attemptCount: attempts\.length[\s\S]*?failureClass: error/)
})

test('failed and busy download cycles schedule a bounded retry rather than waiting a full interval', () => {
  assert.match(agentSource, /const result = await runDownloadCycle\(generation\)/)
  assert.match(agentSource, /result\?\.status === 'success'[\s\S]*?DOWNLOAD_INTERVAL_MS/)
  assert.match(agentSource, /result\?\.status === 'paused'[\s\S]*?DOWNLOAD_BUSY_RETRY_INTERVAL_MS/)
  assert.match(agentSource, /downloadFailureCount \+= 1[\s\S]*?getDownloadRetryDelayMs\(downloadFailureCount\)/)
  assert.match(agentSource, /downloadFailureCount = 0/)
})

test('measurement work is bound to its session and cannot publish into a replacement session', () => {
  assert.ok(agentSource.includes('let sessionGeneration = 0'))
  assert.ok(agentSource.includes('function isCurrentSession(generation)'))
  assert.match(agentSource, /async function measureRoute\(route, purpose, generation = sessionGeneration, downloadHost = DOWNLOAD_HOST\)/)
  assert.match(agentSource, /const host = purpose === 'latency' \? LATENCY_HOST : downloadHost/)
  assert.ok(agentSource.includes('async function measureRoute(route, purpose, generation = sessionGeneration, downloadHost = DOWNLOAD_HOST)'))
  assert.ok(agentSource.includes("const sample = await measureRoute(route, 'latency', generation)"))
  assert.ok(agentSource.includes("if (isCurrentSession(generation) && pairedSuccess && vpsSample?.success"))
  assert.ok(agentSource.includes('void monitorTick(generation)'))
})

test('session stop cancels owned curl processes and drains the previous tick before Sidecar cleanup', () => {
  assert.ok(agentSource.includes('const activeCurlProcesses = new Set()'))
  assert.ok(agentSource.includes('activeCurlProcesses.add(child)'))
  assert.ok(agentSource.includes('activeCurlProcesses.delete(child)'))
  assert.ok(agentSource.includes('function cancelActiveMeasurementProcesses()'))
  const stopStart = agentSource.indexOf('async function stopSession(')
  const stopEnd = agentSource.indexOf('\nasync function handleRequest', stopStart)
  const stopBody = agentSource.slice(stopStart, stopEnd)
  assert.ok(stopBody.indexOf('cancelActiveMeasurementProcesses()') < stopBody.indexOf('await pendingTick.catch'))
  assert.ok(stopBody.indexOf('await pendingTick.catch') < stopBody.indexOf('await stopSidecar()'))
  assert.ok(stopBody.includes("stopSidecar()"))
  assert.ok(agentSource.includes("stopSession('route_guard', { fromMonitorTick: true })"))
})


test('Agent serializes external session mutations and blocks starts after shutdown is requested', () => {
  assert.ok(agentSource.includes('let shutdownRequested = false'))
  assert.ok(agentSource.includes('let sessionMutationQueue = Promise.resolve()'))
  assert.ok(agentSource.includes('function enqueueSessionMutation(operation)'))
  assert.ok(agentSource.includes('await enqueueSessionMutation(() => {'))
  assert.ok(agentSource.includes("if (shutdownRequested) throw new Error('agent_shutting_down')"))
  assert.ok(agentSource.includes("await enqueueSessionMutation(() => stopSession('user'))"))
  assert.ok(agentSource.includes("enqueueSessionMutation(() => stopSession('idle'))"))
  assert.ok(agentSource.includes('shutdownRequested = true'))
  assert.ok(agentSource.includes("await enqueueSessionMutation(() => stopSession('shutdown'))"))
})


test('curl process errors do not complete measurement until the child close event confirms cleanup', () => {
  const start = agentSource.indexOf('function runCurlRequest(')
  const end = agentSource.indexOf('\nasync function runCurl(', start)
  const curlSource = agentSource.slice(start, end)
  const errorHandlerStart = curlSource.indexOf("child.once('error', (error) => {")
  const closeHandlerStart = curlSource.indexOf("child.once('close', (exitCode) => {")
  const errorHandler = curlSource.slice(errorHandlerStart, closeHandlerStart)
  const closeHandler = curlSource.slice(closeHandlerStart)
  assert.ok(errorHandlerStart >= 0 && closeHandlerStart > errorHandlerStart)
  assert.match(errorHandler, /processError = error/)
  assert.doesNotMatch(errorHandler, /finish\(/)
  assert.match(closeHandler, /activeCurlProcesses.delete\(child\)/)
  assert.match(closeHandler, /finish\(/)
  assert.match(curlSource, /const success = exitCode === 0 && !timedOut && !processError && parsed.success/)
})
 
test('Agent uses retryable cleanup while retaining the shutdown start gate and handles signal failures', () => {
  assert.match(agentSource, /const shutdownOperation = createRetryableAsyncOperation\(async \(\) => \{/)
  assert.match(agentSource, /function shutdown\(\) \{\s*shutdownRequested = true\s*return shutdownOperation\(\)/)
  assert.match(agentSource, /function handleShutdownSignal\(\) \{\s*void shutdown\(\)\.then\(/)
  assert.match(agentSource, /process\.on\('SIGINT', handleShutdownSignal\)/)
  assert.match(agentSource, /process\.on\('SIGTERM', handleShutdownSignal\)/)
  assert.doesNotMatch(agentSource, /process\.once\('SIG(?:INT|TERM)'/)
  assert.doesNotMatch(agentSource, /shutdown\(\)\.finally\(/)
  assert.equal((agentSource.match(/\bshutdownRequested\s*=\s*false\b/g) ?? []).length, 1, 'the shutdown gate is initialized once and never reset')
})
