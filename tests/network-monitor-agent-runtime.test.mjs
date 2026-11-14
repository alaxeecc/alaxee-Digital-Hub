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
  assert.match(agentSource, /async function startSession\\s*\\([\\s\\S]*?await startSidecar\\(\\)/)
  assert.match(agentSource, /async function stopSession\\s*\\([\\s\\S]*?await stopSidecar\\(\\)/)
  assert.match(agentSource, /async function monitorTick\\s*\\([\\s\\S]*?await verifyMainRouteStillVps\\(\\)/)
})
