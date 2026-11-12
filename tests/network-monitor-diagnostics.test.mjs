import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeMihomoVersion,
  parsePipePath,
  sanitizeProxyName,
  summarizeProxyTopology,
} from '../scripts/network-monitor/core.mjs'

const pipe = String.raw`\\.\pipe\MihomoParty\mihomo-user-Alaxee-1234`

test('parses only Clash Party Mihomo named pipes', () => {
  assert.equal(parsePipePath(`mihomo-smart.exe -ext-ctl-pipe ${pipe}`), pipe)
  assert.equal(parsePipePath('mihomo.exe -ext-ctl-pipe /tmp/mihomo.sock'), null)
  assert.equal(parsePipePath('other.exe -ext-ctl-pipe \\\\.\\pipe\\Other\\pipe'), null)
  assert.equal(parsePipePath('mihomo.exe'), null)
})

test('normalizes core version without returning unrelated fields', () => {
  assert.deepEqual(normalizeMihomoVersion({ version: 'v1.19.34', premium: true, meta: true, secret: 'do-not-return' }), {
    version: 'v1.19.34', premium: true, meta: true,
  })
})

test('finds a selector containing both Cloudflare Smart and VLESS', () => {
  const payload = { proxies: {
    'Cloudflare Smart Group': { name: 'Cloudflare Smart Group', type: 'Smart', all: ['CF-1', 'CF-2'], now: 'CF-1' },
    'CF-1': { name: 'CF-1', type: 'VLESS' },
    'CF-2': { name: 'CF-2', type: 'VLESS' },
    'VPS VLESS': { name: 'VPS VLESS', type: 'VLESS' },
    'Main Route': { name: 'Main Route', type: 'Selector', all: ['Cloudflare Smart Group', 'VPS VLESS'], now: 'Cloudflare Smart Group' },
  } }
  const topology = summarizeProxyTopology(payload, { 'Cloudflare Smart Group': { 'CF-1': 90, 'CF-2': 80 } })
  assert.equal(topology.comparisonReady, true)
  assert.equal(topology.smartGroups[0].weightsAvailable, true)
  assert.equal(topology.comparisonSelectors[0].smartChoicesCount, 1)
  assert.equal(topology.comparisonSelectors[0].vlessChoicesCount, 1)
  assert.equal(topology.comparisonSelectors[0].currentSelectionKind, 'cloudflare-smart')
  assert.equal(topology.comparisonSelectors[0].label, 'Selector 1')
  assert.equal(JSON.stringify(topology).includes('CF-1'), false)
  assert.equal(JSON.stringify(topology).includes('VPS VLESS'), false)
})

test('reports no safe comparison group instead of guessing', () => {
  const topology = summarizeProxyTopology({ proxies: {
    'Cloudflare Smart Group': { type: 'Smart', all: ['CF-1'] },
    'CF-1': { type: 'VLESS' },
    'VPS VLESS': { type: 'VLESS' },
  } })
  assert.equal(topology.comparisonReady, false)
  assert.match(topology.note, /未发现/)
})

test('redacts IPs, hostnames and credential-like fragments from individual node names', () => {
  const value = sanitizeProxyName('VLESS 204.152.208.245 api.private.example token=abc123')
  assert.doesNotMatch(value, /204\.152\.208\.245|private\.example|abc123/)
  assert.match(value, /\[redacted\]/)
})


test('does not count the same VLESS leaf as both Smart and an independent VPS route', () => {
  const payload = { proxies: {
    'Cloudflare Smart Group': {
      type: 'Smart',
      all: ['VPS VLESS'],
      now: 'VPS VLESS',
    },
    'VPS VLESS': { type: 'VLESS' },
    'Main Route': {
      type: 'Selector',
      all: ['Cloudflare Smart Group', 'VPS VLESS', 'VPS Selector'],
      now: 'VPS VLESS',
    },
    'VPS Selector': {
      type: 'Selector',
      all: ['VPS VLESS', 'DIRECT'],
      now: 'VPS VLESS',
    },
    DIRECT: { type: 'Direct' },
  } }

  const topology = summarizeProxyTopology(payload)
  assert.equal(topology.comparisonReady, false)
  assert.equal(topology.vlessNodeCount, 1)
  assert.equal(topology.smartMemberVlessNodeCount, 1)
  assert.equal(topology.independentVlessNodeCount, 0)
  assert.equal(topology.routeSelectors[0].smartChoicesCount, 1)
  assert.equal(topology.routeSelectors[0].vlessChoicesCount, 0)
  assert.equal(topology.routeSelectors[0].sharedVlessChoicesCount, 1)
  assert.equal(topology.routeSelectors[0].currentSelectionKind, 'vless-shared-with-smart')
  assert.equal(topology.routeSelectors[1].sharedVlessChoicesCount, 1)
  assert.match(topology.note, /同一底层 VLESS 节点/)
  assert.equal(JSON.stringify(topology).includes('VPS VLESS'), false)
})

test('keeps comparison ready when Smart and VPS routes use distinct VLESS leaves', () => {
  const payload = { proxies: {
    'Cloudflare Smart Group': { type: 'Smart', all: ['CF-1', 'CF-2'], now: 'CF-1' },
    'CF-1': { type: 'VLESS' },
    'CF-2': { type: 'VLESS' },
    'VPS VLESS': { type: 'VLESS' },
    'Main Route': {
      type: 'Selector',
      all: ['Cloudflare Smart Group', 'VPS VLESS'],
      now: 'Cloudflare Smart Group',
    },
  } }

  const topology = summarizeProxyTopology(payload)
  assert.equal(topology.comparisonReady, true)
  assert.equal(topology.vlessNodeCount, 3)
  assert.equal(topology.smartMemberVlessNodeCount, 2)
  assert.equal(topology.independentVlessNodeCount, 1)
  assert.equal(topology.comparisonSelectors[0].smartChoicesCount, 1)
  assert.equal(topology.comparisonSelectors[0].vlessChoicesCount, 1)
})
