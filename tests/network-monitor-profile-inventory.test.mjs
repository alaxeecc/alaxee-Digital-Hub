import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  inspectPortableProfileStore,
  parseProfileIndex,
  summarizeStoredProfileYaml,
} from '../scripts/network-monitor/profile-inventory.mjs'

test('parses Clash Party profile index metadata without retaining subscription secrets', () => {
  const parsed = parseProfileIndex(`current: "cloud-profile"
items:
  - id: "cloud-profile"
    type: remote
    name: "Cloudflare EdgeTunnel"
    url: "https://sub.example/private-token"
    authToken: "secret-auth-token"
    ageSecretKey: "AGE-SECRET-KEY"
  - id: vps-profile
    type: remote
    name: "VPS VLESS"
    url: "https://vps.example/private-token"
`)

  assert.equal(parsed.recognized, true)
  assert.equal(parsed.current, 'cloud-profile')
  assert.equal(parsed.items.length, 2)
  assert.deepEqual(parsed.items.map(({ id, type, name, hasSubscriptionUrl, hasAgeSecretKey }) => ({
    id, type, name, hasSubscriptionUrl, hasAgeSecretKey,
  })), [
    { id: 'cloud-profile', type: 'remote', name: 'Cloudflare EdgeTunnel', hasSubscriptionUrl: true, hasAgeSecretKey: true },
    { id: 'vps-profile', type: 'remote', name: 'VPS VLESS', hasSubscriptionUrl: true, hasAgeSecretKey: false },
  ])
  assert.doesNotMatch(JSON.stringify(parsed), /private-token|secret-auth-token|AGE-SECRET-KEY|https:\/\//)
})

test('counts allowlisted block and flow-map structures without exposing source values', () => {
  const summary = summarizeStoredProfileYaml(`mixed-port: 7890
proxies:
  - name: hidden-cloud-node
    type: vless
    server: 203.0.113.10
    uuid: hidden-uuid
  - name: hidden-vps-node
    type: trojan
  - { name: "hidden-flow-vless", type: vless, server: 198.51.100.10, uuid: hidden-flow-uuid, tls: { type: nested-only } }
  - { type: "vmess", name: hidden-flow-vmess, server: 192.0.2.10, uuid: hidden-vmess-uuid }
proxy-providers:
  edge-pool:
    type: http
    url: https://sub.example/private-token
  local-cache:
    type: file
  inline-cache: { type: inline, path: hidden-provider-path }
proxy-groups:
  - name: secret-smart-name
    type: smart
  - name: secret-selector-name
    type: select
  - { name: secret-flow-smart-name, type: smart, proxies: [hidden-flow-vless] }
`)

  assert.equal(summary.state, 'readable')
  assert.equal(summary.proxyCount, 4)
  assert.equal(summary.vlessCount, 2)
  assert.deepEqual(summary.proxyTypeCounts, { VLESS: 2, Trojan: 1, VMess: 1 })
  assert.equal(summary.proxyProviderDefinitionCount, 3)
  assert.deepEqual(summary.proxyProviderTypeCounts, { HTTP: 1, File: 1, Inline: 1 })
  assert.equal(summary.proxyGroupCount, 3)
  assert.equal(summary.smartGroupCount, 2)
  assert.doesNotMatch(
    JSON.stringify(summary),
    /hidden-cloud-node|hidden-vps-node|hidden-flow-vless|hidden-flow-vmess|203\.0\.113\.10|198\.51\.100\.10|192\.0\.2\.10|hidden-uuid|private-token|secret-smart-name|hidden-provider-path|Other/
  )
})

test('summarizes anonymous proxy-group types and references for block and flow YAML', () => {
  const summary = summarizeStoredProfileYaml(`proxies:
  - { name: secret-node-a, type: vless }
proxy-groups:
  - name: secret-selector
    type: select
    proxies:
      - secret-node-a
      - DIRECT
    use:
      - secret-provider
  - name: secret-url-test
    type: url-test
    proxies: [secret-node-a, "secret,node-b"]
    filter: "secret-regex"
  - { name: secret-smart, type: smart, proxies: [secret-node-a, "secret,node-b"], use: [secret-provider-b], include-all: true, tls: { type: nested-only } }
`)

  assert.equal(summary.proxyGroupCount, 3)
  assert.equal(summary.smartGroupCount, 1)
  assert.deepEqual(summary.proxyGroupTypeCounts, {
    Selector: 1,
    URLTest: 1,
    Smart: 1,
  })
  assert.deepEqual(summary.proxyGroupDetails, [
    {
      group: 'group-01',
      type: 'Selector',
      proxyReferenceCount: 2,
      providerReferenceCount: 1,
      includeAll: false,
      includeAllProxies: false,
      includeAllProviders: false,
      hasFilter: false,
      nodeReferenceCount: 1,
      groupReferenceCount: 0,
      builtinReferenceCount: 1,
      ambiguousReferenceCount: 0,
      unresolvedReferenceCount: 0,
      groupReferences: [],
      ruleReferenceCount: 0,
      defaultRuleReferenceCount: 0,
      ambiguousRuleReferenceCount: 0,
    },
    {
      group: 'group-02',
      type: 'URLTest',
      proxyReferenceCount: 2,
      providerReferenceCount: 0,
      includeAll: false,
      includeAllProxies: false,
      includeAllProviders: false,
      hasFilter: true,
      nodeReferenceCount: 1,
      groupReferenceCount: 0,
      builtinReferenceCount: 0,
      ambiguousReferenceCount: 0,
      unresolvedReferenceCount: 1,
      groupReferences: [],
      ruleReferenceCount: 0,
      defaultRuleReferenceCount: 0,
      ambiguousRuleReferenceCount: 0,
    },
    {
      group: 'group-03',
      type: 'Smart',
      proxyReferenceCount: 2,
      providerReferenceCount: 1,
      includeAll: true,
      includeAllProxies: false,
      includeAllProviders: false,
      hasFilter: false,
      nodeReferenceCount: 1,
      groupReferenceCount: 0,
      builtinReferenceCount: 0,
      ambiguousReferenceCount: 0,
      unresolvedReferenceCount: 1,
      groupReferences: [],
      ruleReferenceCount: 0,
      defaultRuleReferenceCount: 0,
      ambiguousRuleReferenceCount: 0,
    },
  ])

  const serialized = JSON.stringify(summary)
  assert.doesNotMatch(
    serialized,
    /secret-selector|secret-url-test|secret-smart|secret-node|secret-provider|secret-regex|nested-only|DIRECT/
  )
})

test('correlates anonymous proxy-group links to cached proxy and group entries', () => {
  const summary = summarizeStoredProfileYaml('proxies:\n  - { name: secret-node-a, type: vless }\n  - name: secret-node-b\n    type: vmess\n  - { name: secret-duplicate-node, type: trojan }\n  - { name: secret-duplicate-node, type: trojan }\nproxy-groups:\n  - name: secret-root\n    type: select\n    proxies: [secret-node-a, secret-auto, DIRECT, secret-missing, secret-duplicate-node]\n  - name: secret-auto\n    type: url-test\n    proxies:\n      - secret-node-a\n      - secret-node-b\n  - { name: secret-leaf, type: fallback, proxies: [secret-node-b] }\nrules:\n  - MATCH,secret-root\n  - RULE-SET,secret-rule-set,secret-auto,no-resolve\n  - DOMAIN,example.invalid,secret-leaf\n  - AND,((DOMAIN,example.invalid),(NETWORK,UDP)),secret-root\n')

  assert.deepEqual(summary.proxyGroupDetails, [
    {
      group: 'group-01',
      type: 'Selector',
      proxyReferenceCount: 5,
      providerReferenceCount: 0,
      includeAll: false,
      includeAllProxies: false,
      includeAllProviders: false,
      hasFilter: false,
      nodeReferenceCount: 1,
      groupReferenceCount: 1,
      builtinReferenceCount: 1,
      ambiguousReferenceCount: 1,
      unresolvedReferenceCount: 1,
      groupReferences: ['group-02'],
      ruleReferenceCount: 2,
      defaultRuleReferenceCount: 1,
      ambiguousRuleReferenceCount: 0,
    },
    {
      group: 'group-02',
      type: 'URLTest',
      proxyReferenceCount: 2,
      providerReferenceCount: 0,
      includeAll: false,
      includeAllProxies: false,
      includeAllProviders: false,
      hasFilter: false,
      nodeReferenceCount: 2,
      groupReferenceCount: 0,
      builtinReferenceCount: 0,
      ambiguousReferenceCount: 0,
      unresolvedReferenceCount: 0,
      groupReferences: [],
      ruleReferenceCount: 1,
      defaultRuleReferenceCount: 0,
      ambiguousRuleReferenceCount: 0,
    },
    {
      group: 'group-03',
      type: 'Fallback',
      proxyReferenceCount: 1,
      providerReferenceCount: 0,
      includeAll: false,
      includeAllProxies: false,
      includeAllProviders: false,
      hasFilter: false,
      nodeReferenceCount: 1,
      groupReferenceCount: 0,
      builtinReferenceCount: 0,
      ambiguousReferenceCount: 0,
      unresolvedReferenceCount: 0,
      groupReferences: [],
      ruleReferenceCount: 1,
      defaultRuleReferenceCount: 0,
      ambiguousRuleReferenceCount: 0,
    },
  ])

  assert.deepEqual(summary.proxyGroupRuleSummary, {
    ruleCount: 4,
    groupTargetReferenceCount: 4,
    ambiguousGroupTargetCount: 0,
  })

  assert.doesNotMatch(
    JSON.stringify(summary),
    /secret-node|secret-root|secret-auto|secret-leaf|secret-missing|secret-duplicate/
  )
})

test('does not attempt to parse Age-encrypted profile payloads', () => {
  assert.deepEqual(summarizeStoredProfileYaml('-----BEGIN AGE ENCRYPTED FILE-----\nsecret payload'), {
    state: 'age_encrypted',
  })
})

test('inspects only indexed Portable profile files and returns a local-only redacted mapping', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'alaxee-profile-inventory-'))
  try {
    const profilesDir = path.join(dataDir, 'profiles')
    await mkdir(profilesDir)
    await writeFile(path.join(dataDir, 'profile.yaml'), `current: vps-profile
items:
  - id: cloud-profile
    type: remote
    name: "Cloudflare EdgeTunnel"
    url: "https://sub.example/secret-token"
  - id: vps-profile
    type: remote
    name: "VPS VLESS"
    url: "https://vps.example/secret-token"
    ageSecretKey: "TOP-SECRET-AGE-KEY"
`)
    await writeFile(path.join(profilesDir, 'cloud-profile.yaml'), `proxies:
  - name: cloud-private-node
    type: vless
  - name: cloud-private-node-2
    type: vless
proxy-groups:
  - name: cloud-smart-group
    type: smart
`)
    await writeFile(path.join(profilesDir, 'vps-profile.yaml'), '-----BEGIN AGE ENCRYPTED FILE-----\nencrypted-payload')

    const result = await inspectPortableProfileStore(dataDir)
    assert.equal(result.state, 'available')
    assert.equal(result.summary.profileCount, 2)
    assert.equal(result.summary.remoteProfileCount, 2)
    assert.equal(result.summary.currentProfileIndex, 'profile-02')
    assert.equal(result.summary.readableProfileCount, 1)
    assert.equal(result.summary.encryptedProfileCount, 1)
    assert.equal(result.profiles[0].localName, 'Cloudflare EdgeTunnel')
    assert.equal(result.profiles[0].proxyCount, 2)
    assert.equal(result.profiles[0].vlessCount, 2)
    assert.equal(result.profiles[0].smartGroupCount, 1)
    assert.equal(result.profiles[1].fileState, 'age_encrypted')
    assert.equal(result.profiles[1].hasAgeSecretKey, true)

    const serialized = JSON.stringify(result)
    assert.doesNotMatch(serialized, /cloud-profile|vps-profile|sub\.example|vps\.example|secret-token|TOP-SECRET-AGE-KEY|cloud-private-node|encrypted-payload/)
    assert.doesNotMatch(serialized, /uuid|server|authToken|ageSecretKey/)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('fails closed when Portable data directory is unavailable', async () => {
  const result = await inspectPortableProfileStore('')
  assert.equal(result.state, 'not_detected')
  assert.equal(result.summary.profileCount, 0)
  assert.deepEqual(result.profiles, [])
})
