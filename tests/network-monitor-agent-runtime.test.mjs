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
  assert.match(agentSource, /Promise\.all\(Array\.from\(\{ length: DOWNLOAD_STREAM_COUNT \}/)
  assert.match(agentSource, /const rangeStart = streamIndex \* requestedBytes/)
  assert.match(agentSource, /const rangeEnd = rangeStart \+ requestedBytes - 1/)
  assert.match(agentSource, /aggregateParallelDownloadSamples\(streams\)/)
  assert.match(agentSource, /child\.once\('spawn', \(\) => \{[\s\S]*?requestStartedAtMs = Number\(process\.hrtime\.bigint\(\)\)/)
})
