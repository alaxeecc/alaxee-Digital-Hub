import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createLocalProviderMap,
  normalizeMihomoVersion,
  parsePipePath,
  parsePipePathsFromLog,
  sanitizeProxyName,
  summarizeProxyProviders,
  summarizeProxyTopology,
} from '../scripts/network-monitor/core.mjs'

const pipe = String.raw`\\.\pipe\MihomoParty\mihomo-user-Alaxee-1234`

test('parses only Clash Party Mihomo named pipes', () => {
  assert.equal(parsePipePath(`mihomo-smart.exe -ext-ctl-pipe ${pipe}`), pipe)
  assert.equal(parsePipePath('mihomo.exe -ext-ctl-pipe /tmp/mihomo.sock'), null)
  assert.equal(parsePipePath('other.exe -ext-ctl-pipe \\\\.\\pipe\\Other\\pipe'), null)
  assert.equal(parsePipePath('mihomo.exe'), null)
})


test('extracts only validated Mihomo IPC paths from Portable app logs', () => {
  const log = [
    '[info] Starting Clash Party',
    '[info] Using IPC path: ' + pipe,
    '[info] Using IPC path: /tmp/not-a-windows-pipe',
    '[info] unrelated startup message',
  ].join('\n')

  assert.deepEqual(parsePipePathsFromLog(log), [pipe])
  assert.deepEqual(parsePipePathsFromLog('no IPC line here'), [])
  assert.deepEqual(parsePipePathsFromLog(null), [])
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
  // Two selector aliases both resolve to this one shared VLESS leaf.
  assert.equal(topology.routeSelectors[0].sharedVlessChoicesCount, 2)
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


test('summarizes inactive proxy-provider nodes and correlates Smart membership', () => {
  const providers = { providers: {
    'EdgeTunnel subscription': {
      name: 'EdgeTunnel subscription',
      type: 'Proxy',
      vehicleType: 'HTTP',
      proxies: [
        { name: 'CF-01', type: 'VLESS', alive: true, history: [{ time: 1730000000000, delay: 42 }] },
        { name: 'CF-02', type: 'VLESS', alive: false },
        { name: 'CF-03', type: 'VMess' },
      ],
      subscriptionInfo: { upload: 'https://secret.example/token=hidden' },
    },
    'My VPS': {
      name: 'My VPS',
      type: 'Proxy',
      vehicleType: 'File',
      proxies: [{ name: 'VPS-01', type: 'VLESS', alive: true }],
    },
  } }
  const proxies = { proxies: {
    'Cloudflare Smart Group': {
      type: 'Smart',
      all: ['CF-01'],
      now: 'CF-01',
    },
  } }
  const weights = {
    'Cloudflare Smart Group': [
      { Name: 'CF-01', Weight: 100 },
      { Name: 'CF-02', Weight: 80 },
    ],
  }

  const inventory = summarizeProxyProviders(providers, proxies, weights)
  assert.equal(inventory.state, 'available')
  assert.equal(inventory.providerCount, 2)
  assert.equal(inventory.totalNodeCount, 4)
  assert.equal(inventory.providers[0].id, 'provider-01')
  assert.equal(inventory.providers[0].nodeCount, 3)
  assert.equal(inventory.providers[0].leafNodeCount, 3)
  assert.equal(inventory.providers[0].groupEntryCount, 0)
  assert.equal(inventory.totalLeafNodeCount, 4)
  assert.equal(inventory.providers[0].aliveCount, 1)
  assert.equal(inventory.providers[0].deadCount, 1)
  assert.equal(inventory.providers[0].smartMemberPool, true)
  assert.equal(inventory.providers[1].nodeCount, 1)
  assert.equal(inventory.providers[1].smartMemberPool, false)
  assert.equal(inventory.smartGroups[0].leafMemberCount, 1)
  assert.equal(inventory.smartGroups[0].weightEntryCount, 2)
  assert.equal(inventory.smartGroups[0].weightResponseShape, 'array')
  assert.equal(inventory.smartGroups[0].weightRawEntryCount, 2)
  assert.equal(inventory.smartGroups[0].providers[0].weightedNodeCount, 2)
  assert.doesNotMatch(JSON.stringify(inventory), /EdgeTunnel subscription|My VPS|CF-01|VPS-01|secret\.example|hidden/)
})

test('reports provider inventory as unavailable when the endpoint is unsupported', () => {
  const inventory = summarizeProxyProviders(null, { proxies: {} })
  assert.equal(inventory.state, 'unavailable')
  assert.equal(inventory.providerCount, 0)
  assert.deepEqual(inventory.providers, [])
})


test('does not treat a nested Smart or Selector group as a provider node pool', () => {
  const providers = { providers: {
    'EdgeTunnel subscription': {
      vehicleType: 'Compatible',
      proxies: [
        { name: 'Nested Smart Group', type: 'Smart' },
        { name: 'Nested Selector', type: 'Selector' },
        { name: 'CF-01', type: 'VLESS', alive: true },
      ],
    },
    'My VPS': {
      vehicleType: 'Compatible',
      proxies: [{ name: 'VPS-01', type: 'VLESS', alive: true }],
    },
  } }
  const proxies = { proxies: {
    'Cloudflare Smart Group': { type: 'Smart', all: ['Nested Smart Group'] },
  } }

  const inventory = summarizeProxyProviders(providers, proxies)
  assert.equal(inventory.totalNodeCount, 4)
  assert.equal(inventory.totalLeafNodeCount, 2)
  assert.equal(inventory.providers[0].groupEntryCount, 2)
  assert.equal(inventory.providers[0].leafNodeCount, 1)
  assert.equal(inventory.providers[0].smartMemberPool, false)
  assert.equal(inventory.smartGroups[0].memberCount, 1)
  assert.equal(inventory.smartGroups[0].leafMemberCount, 0)
  assert.equal(inventory.smartGroups[0].providers.length, 0)
})

test('reports an empty Smart weights payload without claiming weights are available', () => {
  const proxies = { proxies: {
    'Cloudflare Smart Group': { type: 'Smart', all: ['CF-01'] },
    'CF-01': { type: 'VLESS' },
  } }
  const topology = summarizeProxyTopology(proxies, { 'Cloudflare Smart Group': [] })
  const inventory = summarizeProxyProviders({
    providers: {
      'EdgeTunnel subscription': {
        proxies: [{ name: 'CF-01', type: 'VLESS', alive: true }],
      },
    },
  }, proxies, { 'Cloudflare Smart Group': [] })

  assert.equal(topology.smartGroups[0].weightsAvailable, false)
  assert.equal(inventory.smartGroups[0].weightEntryCount, 0)
  assert.equal(inventory.smartGroups[0].weightResponseShape, 'empty-array')
  assert.equal(inventory.smartGroups[0].weightRawEntryCount, 0)
})


test('unwraps wrapped Smart weight arrays without returning object-map proxy names', () => {
  const proxies = { proxies: {
    'Cloudflare Smart Group': { type: 'Smart', all: ['CF-01'] },
    'CF-01': { type: 'VLESS' },
  } }
  const arrayInventory = summarizeProxyProviders({
    providers: {
      'EdgeTunnel subscription': {
        proxies: [{ name: 'CF-01', type: 'VLESS', alive: true }],
      },
    },
  }, proxies, {
    'Cloudflare Smart Group': {
      weights: [{ Name: 'CF-01', Weight: 42 }],
    },
  })
  const mapInventory = summarizeProxyProviders({
    providers: {
      'EdgeTunnel subscription': {
        proxies: [{ name: 'CF-01', type: 'VLESS', alive: true }],
      },
    },
  }, proxies, {
    'Cloudflare Smart Group': {
      'private-node-label': 42,
    },
  })

  assert.equal(arrayInventory.smartGroups[0].weightEntryCount, 1)
  assert.equal(arrayInventory.smartGroups[0].weightResponseShape, 'array')
  assert.equal(mapInventory.smartGroups[0].weightEntryCount, 1)
  assert.deepEqual(mapInventory.smartGroups[0].weightEntryFieldNames, [])
  assert.equal(JSON.stringify(mapInventory).includes('private-node-label'), false)
})


test('local provider map exposes only safe ownership diagnostics and provider source metadata', () => {
  const providers = { providers: {
    'EdgeTunnel subscription': {
      vehicleType: 'HTTP',
      updatedAt: '2026-11-13T00:00:00Z',
      subscriptionInfo: { upload: 10, download: 20, total: 100 },
      proxies: [
        { name: 'duplicate-vless', type: 'VLESS' },
        { name: 'internal group', type: 'Selector' },
      ],
    },
    'My VPS': {
      vehicleType: 'Compatible',
      proxies: [{ name: 'duplicate-vless', type: 'VLESS' }],
    },
  } }
  const proxies = { proxies: {
    'Cloudflare Smart': { type: 'Smart', all: ['duplicate-vless'] },
    'duplicate-vless': { type: 'VLESS' },
    'internal group': { type: 'Selector', all: ['duplicate-vless'] },
  } }
  const localMap = createLocalProviderMap(providers, proxies)
  const publicInventory = summarizeProxyProviders(providers, proxies)

  assert.deepEqual(localMap.providers, [
    {
      id: 'provider-01',
      localName: 'EdgeTunnel subscription',
      vehicleType: 'HTTP',
      recordCount: 2,
      terminalNodeCount: 1,
      vlessTerminalNodeCount: 1,
      groupEntryCount: 1,
      duplicateNodeNameCount: 1,
      hasUpdatedAt: true,
      hasSubscriptionInfo: true,
    },
    {
      id: 'provider-02',
      localName: 'My VPS',
      vehicleType: 'Compatible',
      recordCount: 1,
      terminalNodeCount: 1,
      vlessTerminalNodeCount: 1,
      groupEntryCount: 0,
      duplicateNodeNameCount: 1,
      hasUpdatedAt: false,
      hasSubscriptionInfo: false,
    },
  ])
  assert.deepEqual(localMap.smartMembership, [{
    label: 'Cloudflare Smart 1',
    members: [{
      activeProxyPresent: true,
      activeProxyProviderNameField: 'missing',
      explicitProviderId: null,
      candidateProviderIds: ['provider-01', 'provider-02'],
      candidateCount: 2,
    }],
  }])
  assert.equal(JSON.stringify(localMap).includes('duplicate-vless'), false)
  assert.equal(JSON.stringify(publicInventory).includes('EdgeTunnel subscription'), false)
  assert.equal(JSON.stringify(publicInventory).includes('My VPS'), false)
})


test('uses the Mihomo provider-name field when proxy labels are duplicated', () => {
  const providers = { providers: {
    default: { proxies: [{ name: 'same-vless', type: 'VLESS' }] },
    'Smart Group': { proxies: [{ name: 'same-vless', type: 'VLESS' }] },
  } }
  const proxies = { proxies: {
    'Cloudflare Smart': { type: 'Smart', all: ['same-vless'] },
    'same-vless': { type: 'VLESS', 'provider-name': 'Smart Group' },
  } }

  const inventory = summarizeProxyProviders(providers, proxies)
  assert.equal(inventory.smartGroups[0].providers.length, 1)
  assert.equal(inventory.smartGroups[0].providers[0].providerId, 'provider-02')
  assert.equal(inventory.smartGroups[0].providers[0].memberNodeCount, 1)
  assert.equal(inventory.ambiguousSmartNodeCount, 0)
})

test('does not guess provider identity when duplicate proxy labels have no provider-name', () => {
  const providers = { providers: {
    default: { proxies: [{ name: 'same-vless', type: 'VLESS' }] },
    'Smart Group': { proxies: [{ name: 'same-vless', type: 'VLESS' }] },
  } }
  const proxies = { proxies: {
    'Cloudflare Smart': { type: 'Smart', all: ['same-vless'] },
    'same-vless': { type: 'VLESS' },
  } }

  const inventory = summarizeProxyProviders(providers, proxies)
  assert.equal(inventory.smartGroups[0].providers.length, 0)
  assert.equal(inventory.smartGroups[0].ambiguousNodeCount, 1)
  assert.equal(inventory.ambiguousSmartNodeCount, 1)
  assert.equal(inventory.unmatchedSmartNodeCount, 0)
})
