import { lstat, readFile } from 'node:fs/promises'
import path from 'node:path'
import { sanitizeProxyName } from './core.mjs'

const MAX_INDEX_BYTES = 1024 * 1024
const MAX_PROFILE_BYTES = 12 * 1024 * 1024
const MAX_PROFILE_ITEMS = 80
const PROFILE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const KNOWN_PROXY_TYPES = new Map([
  ['vless', 'VLESS'], ['vmess', 'VMess'], ['trojan', 'Trojan'],
  ['shadowsocks', 'Shadowsocks'], ['ss', 'Shadowsocks'],
  ['hysteria', 'Hysteria'], ['hysteria2', 'Hysteria2'], ['tuic', 'TUIC'],
  ['socks5', 'SOCKS5'], ['http', 'HTTP'], ['ssh', 'SSH'],
  ['wireguard', 'WireGuard'], ['anytls', 'AnyTLS'], ['snell', 'Snell'],
  ['direct', 'Direct'], ['reject', 'Reject'],
])
const KNOWN_PROVIDER_TYPES = new Map([
  ['http', 'HTTP'], ['file', 'File'], ['inline', 'Inline'], ['compatible', 'Compatible'],
])
const KNOWN_GROUP_TYPES = new Map([
  ['select', 'Selector'], ['selector', 'Selector'], ['url-test', 'URLTest'],
  ['fallback', 'Fallback'], ['load-balance', 'LoadBalance'], ['smart', 'Smart'],
])

function parseYamlScalar(raw) {
  const value = String(raw ?? '').trim()
  if (!value) return ''
  if (value.startsWith('"')) {
    const match = value.match(/^"(?:\\.|[^"\\])*"/)
    if (match) {
      try { return JSON.parse(match[0]) } catch { return match[0].slice(1, -1) }
    }
  }
  if (value.startsWith("'")) {
    const match = value.match(/^'(?:''|[^'])*'/)
    if (match) return match[0].slice(1, -1).replace(/''/g, "'")
  }
  return value.replace(/\s+#.*$/, '').trim()
}

/**
 * Parse only the public profile index fields needed for inventory. Secret-bearing
 * fields (URL, auth token, age key, user agent, etc.) are never retained.
 */
export function parseProfileIndex(content) {
  if (typeof content !== 'string' || !content.trim()) {
    return { recognized: false, current: '', items: [], truncated: false }
  }

  const lines = content.split(/\r?\n/)
  let current = ''
  let inItems = false
  let recognized = false
  let item = null
  let truncated = false
  const items = []

  for (const line of lines) {
    if (!inItems) {
      const currentMatch = line.match(/^current:\s*(.*)$/)
      if (currentMatch) current = parseYamlScalar(currentMatch[1])
      if (/^items:\s*(?:#.*)?$/.test(line) || /^items:\s*\[\s*\]\s*(?:#.*)?$/.test(line)) {
        inItems = true
        recognized = true
      }
      continue
    }

    if (!line.trim() || /^\s*#/.test(line)) continue
    if (!/^\s/.test(line)) break

    const entryMatch = line.match(/^ {2}-\s*(?:(?:([A-Za-z0-9_-]+):)\s*(.*))?$/)
    if (entryMatch) {
      item = { id: '', type: 'unknown', name: '', hasSubscriptionUrl: false, hasAgeSecretKey: false }
      if (entryMatch[1]) setIndexField(item, entryMatch[1], entryMatch[2])
      if (items.length < MAX_PROFILE_ITEMS) items.push(item)
      else { item = null; truncated = true }
      continue
    }

    const fieldMatch = line.match(/^ {4}([A-Za-z0-9_-]+):\s*(.*)$/)
    if (fieldMatch && item) setIndexField(item, fieldMatch[1], fieldMatch[2])
  }

  return {
    recognized,
    current,
    items: items.filter((entry) => entry.id),
    truncated,
  }
}

function setIndexField(item, key, rawValue) {
  const value = parseYamlScalar(rawValue)
  if (key === 'id') item.id = value
  else if (key === 'type') item.type = ['remote', 'local', 'plugin'].includes(value) ? value : 'unknown'
  else if (key === 'name') item.name = value
  else if (key === 'url') item.hasSubscriptionUrl = Boolean(value)
  else if (key === 'ageSecretKey') item.hasAgeSecretKey = Boolean(value)
}

function rootSection(lines, sectionName) {
  const startPattern = new RegExp('^' + sectionName + ':\\s*(.*)$')
  const start = lines.findIndex((line) => startPattern.test(line))
  if (start < 0) return null
  let end = lines.length
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^[^\s#][^:]*:\s*/.test(lines[index])) {
      end = index
      break
    }
  }
  return { header: lines[start], lines: lines.slice(start + 1, end) }
}

function countSequenceEntries(lines) {
  return lines.filter((line) => /^ {2}-\s/.test(line)).length
}

function splitFlowMapEntries(content) {
  const entries = []
  let start = 0
  let curlyDepth = 0
  let squareDepth = 0
  let quote = ''

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index]
    const next = content[index + 1]

    if (quote === '"') {
      if (character === '\\') index += 1
      else if (character === '"') quote = ''
      continue
    }

    if (quote === "'") {
      if (character === "'" && next === "'") index += 1
      else if (character === "'") quote = ''
      continue
    }

    if (character === '"' || character === "'") {
      quote = character
      continue
    }
    if (character === '{') {
      curlyDepth += 1
      continue
    }
    if (character === '[') {
      squareDepth += 1
      continue
    }
    if (character === '}') {
      if (curlyDepth === 0) {
        entries.push(content.slice(start, index))
        return entries
      }
      curlyDepth -= 1
      continue
    }
    if (character === ']') {
      squareDepth = Math.max(0, squareDepth - 1)
      continue
    }
    if (character === ',' && curlyDepth === 0 && squareDepth === 0) {
      entries.push(content.slice(start, index))
      start = index + 1
    }
  }

  if (start < content.length) entries.push(content.slice(start))
  return entries
}

function flowMapBody(line) {
  const sequenceEntry = line.match(/^ {2}-\s*\{(.*)$/)
  if (sequenceEntry) return sequenceEntry[1]

  const mappingEntry = line.match(/^ {2}(?:"[^"]+"|'(?:''|[^'])*'|[^#\s][^:]*):\s*\{(.*)$/)
  return mappingEntry?.[1] ?? null
}

function flowMapTypeValues(line) {
  const body = flowMapBody(line)
  if (body === null) return []

  const values = []
  for (const entry of splitFlowMapEntries(body)) {
    const match = entry.match(/^\s*(?:"type"|'type'|type)\s*:\s*(.*?)\s*$/)
    if (match) values.push(match[1])
  }
  return values
}

function incrementTypeCount(counts, rawValue, knownTypes) {
  const normalized = parseYamlScalar(rawValue).toLowerCase()
  const label = knownTypes.get(normalized) ?? 'Other'
  counts[label] = (counts[label] ?? 0) + 1
}

function tallyTypes(lines, knownTypes, indentation = 4) {
  const typePattern = new RegExp('^ {' + indentation + '}type:\\s*(.*)$')
  const counts = {}

  for (const line of lines) {
    const blockMatch = line.match(typePattern)
    if (blockMatch) incrementTypeCount(counts, blockMatch[1], knownTypes)

    for (const rawValue of flowMapTypeValues(line)) {
      incrementTypeCount(counts, rawValue, knownTypes)
    }
  }

  return counts
}

function flowMapProperties(body) {
  const properties = new Map()

  for (const entry of splitFlowMapEntries(body)) {
    const match = entry.match(/^\s*(?:"((?:\\.|[^"\\])*)"|'((?:''|[^'])*)'|([A-Za-z0-9_-]+))\s*:\s*(.*?)\s*$/)
    if (!match) continue
    const key = match[1] ?? match[2]?.replace(/''/g, "'") ?? match[3]
    properties.set(key, match[4])
  }

  return properties
}

function flowSequenceItemCount(rawValue) {
  const value = String(rawValue ?? '').trim()
  if (!value || /^(?:null|~)$/i.test(value) || value === '[]') return 0

  if (value.startsWith('[') && value.endsWith(']')) {
    const body = value.slice(1, -1).trim()
    if (!body) return 0
    return splitFlowMapEntries(body).filter((entry) => entry.trim()).length
  }

  return 1
}

function countGroupPropertyReference(value) {
  return flowSequenceItemCount(value)
}

function parseSequenceScalars(value) {
  const raw = String(value ?? '').trim()
  if (!raw || /^(?:null|~)$/i.test(raw)) return []

  if (raw.startsWith('[') && raw.endsWith(']')) {
    const body = raw.slice(1, -1).trim()
    if (!body) return []
    return splitFlowMapEntries(body)
      .map((entry) => parseYamlScalar(entry))
      .filter(Boolean)
  }

  return [parseYamlScalar(raw)].filter(Boolean)
}

function collectProxyNames(lines) {
  const names = []
  let currentName = null
  let active = false

  const finishCurrent = () => {
    if (currentName) names.push(currentName)
    currentName = null
    active = false
  }

  for (const line of lines) {
    const start = line.match(/^ {2}-\s*(.*)$/)
    if (start) {
      finishCurrent()
      active = true
      const rest = start[1].trim()

      if (rest.startsWith('{')) {
        const name = flowMapProperties(rest.slice(1)).get('name')
        if (name !== undefined) names.push(parseYamlScalar(name))
        active = false
        continue
      }

      const inline = rest.match(/^(?:"([^"]+)"|'((?:''|[^'])*)'|([A-Za-z0-9_-]+)):\s*(.*)$/)
      if (inline) {
        const key = inline[1] ?? inline[2]?.replace(/''/g, "'") ?? inline[3]
        if (key === 'name') currentName = parseYamlScalar(inline[4])
      }
      continue
    }

    if (!active) continue
    const property = line.match(/^ {4}(?:"name"|'name'|name):\s*(.*)$/)
    if (property) currentName = parseYamlScalar(property[1])
  }

  finishCurrent()
  return names.filter(Boolean)
}

function createGroupSummary(index) {
  return {
    group: 'group-' + String(index).padStart(2, '0'),
    type: 'Other',
    proxyReferenceCount: 0,
    providerReferenceCount: 0,
    includeAll: false,
    includeAllProxies: false,
    includeAllProviders: false,
    hasFilter: false,
    sourceName: '',
    proxyReferences: [],
  }
}

function applyGroupFlowProperties(group, body) {
  const properties = flowMapProperties(body)
  const name = properties.get('name')
  if (name !== undefined) group.sourceName = parseYamlScalar(name)

  const type = properties.get('type')
  if (type !== undefined) {
    const normalized = parseYamlScalar(type).toLowerCase()
    group.type = KNOWN_GROUP_TYPES.get(normalized) ?? 'Other'
  }

  if (properties.has('proxies')) {
    group.proxyReferences = parseSequenceScalars(properties.get('proxies'))
    group.proxyReferenceCount = group.proxyReferences.length
  }
  if (properties.has('use')) {
    group.providerReferenceCount = countGroupPropertyReference(properties.get('use'))
  }

  group.includeAll = parseYamlScalar(properties.get('include-all')).toLowerCase() === 'true'
  group.includeAllProxies = parseYamlScalar(properties.get('include-all-proxies')).toLowerCase() === 'true'
  group.includeAllProviders = parseYamlScalar(properties.get('include-all-providers')).toLowerCase() === 'true'
  group.hasFilter = properties.has('filter')
}

function splitRuleArguments(value) {
  const fields = []
  let start = 0
  let parenthesesDepth = 0
  let bracketDepth = 0
  let braceDepth = 0
  let quote = ''

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    const next = value[index + 1]

    if (quote === '"') {
      if (character === '\\') index += 1
      else if (character === '"') quote = ''
      continue
    }

    if (quote === "'") {
      if (character === "'" && next === "'") index += 1
      else if (character === "'") quote = ''
      continue
    }

    if (character === '"' || character === "'") {
      quote = character
      continue
    }
    if (character === '(') parenthesesDepth += 1
    else if (character === ')') parenthesesDepth = Math.max(0, parenthesesDepth - 1)
    else if (character === '[') bracketDepth += 1
    else if (character === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    else if (character === '{') braceDepth += 1
    else if (character === '}') braceDepth = Math.max(0, braceDepth - 1)
    else if (
      character === ',' &&
      parenthesesDepth === 0 &&
      bracketDepth === 0 &&
      braceDepth === 0
    ) {
      fields.push(value.slice(start, index).trim())
      start = index + 1
    }
  }

  fields.push(value.slice(start).trim())
  return fields
}

function summarizeGroupRuleTargets(lines, groups) {
  const nameIndexes = new Map()
  const counts = groups.map(() => ({
    ruleReferenceCount: 0,
    defaultRuleReferenceCount: 0,
    ambiguousRuleReferenceCount: 0,
  }))

  for (const [index, group] of groups.entries()) {
    if (!group.sourceName) continue
    const indexes = nameIndexes.get(group.sourceName) ?? []
    indexes.push(index)
    nameIndexes.set(group.sourceName, indexes)
  }

  let ruleCount = 0
  let groupTargetReferenceCount = 0
  let ambiguousGroupTargetCount = 0

  for (const line of lines) {
    const entry = line.match(/^ {2}-\s*(.*)$/)
    if (!entry) continue

    ruleCount += 1
    const rawRule = parseYamlScalar(entry[1])
    const fields = splitRuleArguments(rawRule)
    const type = String(fields[0] ?? '').trim().toUpperCase()
    const targetIndex = type === 'MATCH' || type === 'FINAL' ? 1 : 2
    const target = parseYamlScalar(fields[targetIndex] ?? '')
    if (!target) continue

    const indexes = nameIndexes.get(target) ?? []
    if (indexes.length === 1) {
      const index = indexes[0]
      counts[index].ruleReferenceCount += 1
      if (type === 'MATCH' || type === 'FINAL') {
        counts[index].defaultRuleReferenceCount += 1
      }
      groupTargetReferenceCount += 1
    } else if (indexes.length > 1) {
      for (const index of indexes) counts[index].ambiguousRuleReferenceCount += 1
      ambiguousGroupTargetCount += 1
    }
  }

  return {
    counts,
    summary: { ruleCount, groupTargetReferenceCount, ambiguousGroupTargetCount },
  }
}

function correlateGroupReferences(groups, proxyNames) {
  const proxyNameCounts = new Map()
  const groupNameIndexes = new Map()
  const builtInNames = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'GLOBAL', 'COMPATIBLE'])

  for (const name of proxyNames) {
    proxyNameCounts.set(name, (proxyNameCounts.get(name) ?? 0) + 1)
  }

  for (const [index, group] of groups.entries()) {
    if (!group.sourceName) continue
    const indexes = groupNameIndexes.get(group.sourceName) ?? []
    indexes.push(index)
    groupNameIndexes.set(group.sourceName, indexes)
  }

  return groups.map((group) => {
    let nodeReferenceCount = 0
    let groupReferenceCount = 0
    let builtinReferenceCount = 0
    let ambiguousReferenceCount = 0
    let unresolvedReferenceCount = 0
    const groupReferences = new Set()

    for (const name of group.proxyReferences) {
      const proxyCount = proxyNameCounts.get(name) ?? 0
      const groupIndexes = groupNameIndexes.get(name) ?? []

      if (proxyCount === 1 && groupIndexes.length === 0) {
        nodeReferenceCount += 1
      } else if (proxyCount === 0 && groupIndexes.length === 1) {
        groupReferenceCount += 1
        groupReferences.add(groups[groupIndexes[0]].group)
      } else if (proxyCount > 0 || groupIndexes.length > 0) {
        ambiguousReferenceCount += 1
      } else if (builtInNames.has(String(name).toUpperCase())) {
        builtinReferenceCount += 1
      } else {
        unresolvedReferenceCount += 1
      }
    }

    const {
      sourceName: _sourceName,
      proxyReferences: _proxyReferences,
      ...safeGroup
    } = group

    return {
      ...safeGroup,
      nodeReferenceCount,
      groupReferenceCount,
      builtinReferenceCount,
      ambiguousReferenceCount,
      unresolvedReferenceCount,
      groupReferences: [...groupReferences],
    }
  })
}

function summarizeProxyGroups(lines, proxyLines, ruleLines) {
  const groups = []
  let current = null
  let listTarget = null

  const finishCurrent = () => {
    if (!current) return
    groups.push(current)
    current = null
    listTarget = null
  }

  for (const line of lines) {
    const start = line.match(/^ {2}-\s*(.*)$/)
    if (start) {
      finishCurrent()
      const index = groups.length + 1
      const rest = start[1].trim()

      if (rest.startsWith('{')) {
        const group = createGroupSummary(index)
        applyGroupFlowProperties(group, rest.slice(1))
        groups.push(group)
        continue
      }

      current = createGroupSummary(index)
      const inlineProperty = rest.match(/^(?:"([^"]+)"|'((?:''|[^'])*)'|([A-Za-z0-9_-]+)):\s*(.*)$/)
      if (inlineProperty) {
        const key = inlineProperty[1] ?? inlineProperty[2]?.replace(/''/g, "'") ?? inlineProperty[3]
        const value = inlineProperty[4]
        if (key === 'name') {
          current.sourceName = parseYamlScalar(value)
        } else if (key === 'type') {
          current.type = KNOWN_GROUP_TYPES.get(parseYamlScalar(value).toLowerCase()) ?? 'Other'
        } else if (key === 'proxies') {
          current.proxyReferences = parseSequenceScalars(value)
          current.proxyReferenceCount = current.proxyReferences.length
          if (!value.trim()) listTarget = 'proxies'
        } else if (key === 'use') {
          current.providerReferenceCount = countGroupPropertyReference(value)
          if (!value.trim()) listTarget = 'use'
        }
      }
      continue
    }

    if (!current) continue
    if (!line.trim() || /^\s*#/.test(line)) continue

    const property = line.match(/^ {4}(?:"([^"]+)"|'((?:''|[^'])*)'|([A-Za-z0-9_-]+)):\s*(.*)$/)
    if (property) {
      const key = property[1] ?? property[2]?.replace(/''/g, "'") ?? property[3]
      const value = property[4]
      listTarget = null

      if (key === 'name') {
        current.sourceName = parseYamlScalar(value)
      } else if (key === 'type') {
        current.type = KNOWN_GROUP_TYPES.get(parseYamlScalar(value).toLowerCase()) ?? 'Other'
      } else if (key === 'proxies') {
        current.proxyReferences = parseSequenceScalars(value)
        current.proxyReferenceCount = current.proxyReferences.length
        if (!value.trim()) listTarget = 'proxies'
      } else if (key === 'use') {
        current.providerReferenceCount = countGroupPropertyReference(value)
        if (!value.trim()) listTarget = 'use'
      } else if (key === 'include-all') {
        current.includeAll = parseYamlScalar(value).toLowerCase() === 'true'
      } else if (key === 'include-all-proxies') {
        current.includeAllProxies = parseYamlScalar(value).toLowerCase() === 'true'
      } else if (key === 'include-all-providers') {
        current.includeAllProviders = parseYamlScalar(value).toLowerCase() === 'true'
      } else if (key === 'filter') {
        current.hasFilter = Boolean(value.trim())
      }
      continue
    }

    if (listTarget && /^ {6}-\s*/.test(line)) {
      const item = parseYamlScalar(line.replace(/^ {6}-\s*/, ''))
      if (listTarget === 'proxies' && item) {
        current.proxyReferences.push(item)
        current.proxyReferenceCount = current.proxyReferences.length
      }
      if (listTarget === 'use') current.providerReferenceCount += 1
      continue
    }

    if (/^ {0,3}\S/.test(line)) listTarget = null
  }

  finishCurrent()

  const typeCounts = {}
  for (const group of groups) {
    typeCounts[group.type] = (typeCounts[group.type] ?? 0) + 1
  }

  const ruleTargets = summarizeGroupRuleTargets(ruleLines, groups)
  const correlatedGroups = correlateGroupReferences(groups, collectProxyNames(proxyLines))
    .map((group, index) => ({ ...group, ...ruleTargets.counts[index] }))

  return {
    groups: correlatedGroups,
    typeCounts,
    ruleSummary: ruleTargets.summary,
  }
}

function countProviderDefinitions(lines) {
  return lines.filter((line) =>
    /^ {2}(?:"[^"]+"|'[^']+'|[^#\s][^:]*):\s*(?:#.*|\{.*\})?$/.test(line)
  ).length
}

/**
 * Count only known Mihomo YAML sections and allowlisted protocol types. This is
 * intentionally not a general YAML parser and never returns node/provider names,
 * servers, UUIDs, URLs, or any source values.
 */
export function summarizeStoredProfileYaml(content) {
  if (typeof content !== 'string') return { state: 'unreadable' }
  if (/^\s*-----BEGIN AGE ENCRYPTED FILE-----/.test(content)) {
    return { state: 'age_encrypted' }
  }

  const lines = content.split(/\r?\n/)
  const proxies = rootSection(lines, 'proxies')
  const providers = rootSection(lines, 'proxy-providers')
  const groups = rootSection(lines, 'proxy-groups')
  const rules = rootSection(lines, 'rules')
  if (!proxies && !providers && !groups) return { state: 'unrecognized' }

  const proxyLines = proxies?.lines ?? []
  const providerLines = providers?.lines ?? []
  const groupLines = groups?.lines ?? []
  const ruleLines = rules?.lines ?? []
  const proxyTypes = tallyTypes(proxyLines, KNOWN_PROXY_TYPES)
  const providerTypes = tallyTypes(providerLines, KNOWN_PROVIDER_TYPES)
  const groupSummary = summarizeProxyGroups(groupLines, proxyLines, ruleLines)

  return {
    state: 'readable',
    proxyCount: countSequenceEntries(proxyLines),
    vlessCount: proxyTypes.VLESS ?? 0,
    proxyTypeCounts: proxyTypes,
    proxyProviderDefinitionCount: countProviderDefinitions(providerLines),
    proxyProviderTypeCounts: providerTypes,
    proxyGroupCount: groupSummary.groups.length,
    smartGroupCount: groupSummary.typeCounts.Smart ?? 0,
    proxyGroupTypeCounts: groupSummary.typeCounts,
    proxyGroupDetails: groupSummary.groups,
    proxyGroupRuleSummary: groupSummary.ruleSummary,
  }
}

async function safeReadRegularFile(filePath, maxBytes) {
  const info = await lstat(filePath)
  if (info.isSymbolicLink()) return { state: 'symlink_blocked' }
  if (!info.isFile()) return { state: 'not_a_file' }
  if (info.size > maxBytes) return { state: 'too_large', size: info.size }
  const content = await readFile(filePath, 'utf8')
  if (Buffer.byteLength(content, 'utf8') > maxBytes) return { state: 'too_large' }
  return { state: 'readable', content, size: info.size }
}

/**
 * Read-only inventory of the exact Clash Party Portable data directory.
 * The caller must derive this path from the running core's parent executable
 * and the Portable marker; this function never searches the disk.
 */
export async function inspectPortableProfileStore(dataDir) {
  if (typeof dataDir !== 'string' || !dataDir.trim()) {
    return { state: 'not_detected', summary: emptySummary(), profiles: [] }
  }

  let rootInfo
  try { rootInfo = await lstat(dataDir) } catch (error) {
    return { state: error?.code === 'ENOENT' ? 'data_dir_missing' : 'unavailable', summary: emptySummary(), profiles: [] }
  }
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
    return { state: 'unsafe_data_dir', summary: emptySummary(), profiles: [] }
  }

  let indexFile
  try {
    indexFile = await safeReadRegularFile(path.join(dataDir, 'profile.yaml'), MAX_INDEX_BYTES)
  } catch (error) {
    return { state: error?.code === 'ENOENT' ? 'index_missing' : 'index_unreadable', summary: emptySummary(), profiles: [] }
  }
  if (indexFile.state !== 'readable') {
    return { state: indexFile.state, summary: emptySummary(), profiles: [] }
  }

  const index = parseProfileIndex(indexFile.content)
  if (!index.recognized) {
    return { state: 'index_unrecognized', summary: emptySummary(), profiles: [] }
  }

  const profilesDir = path.join(dataDir, 'profiles')
  let profilesDirInfo
  try { profilesDirInfo = await lstat(profilesDir) } catch { profilesDirInfo = null }
  const profilesDirSafe = Boolean(profilesDirInfo && profilesDirInfo.isDirectory() && !profilesDirInfo.isSymbolicLink())
  const profiles = []

  for (const [indexPosition, entry] of index.items.entries()) {
    const profileIndex = indexPosition + 1
    const localName = sanitizeProxyName(entry.name) || 'Profile ' + profileIndex
    let fileState = 'unavailable'
    let structure = { state: 'unavailable' }

    if (!PROFILE_ID_PATTERN.test(entry.id) || entry.id === '.' || entry.id === '..') {
      fileState = 'invalid_profile_id'
    } else if (!profilesDirSafe) {
      fileState = 'profiles_dir_unavailable'
    } else {
      const profilesRoot = path.resolve(profilesDir)
      const profilePath = path.resolve(profilesRoot, entry.id + '.yaml')
      if (!profilePath.startsWith(profilesRoot + path.sep)) {
        fileState = 'invalid_profile_path'
      } else {
        try {
          const file = await safeReadRegularFile(profilePath, MAX_PROFILE_BYTES)
          fileState = file.state
          if (file.state === 'readable') {
            structure = summarizeStoredProfileYaml(file.content)
            fileState = structure.state
          }
        } catch (error) {
          fileState = error?.code === 'ENOENT'
            ? entry.id === 'default' ? 'implicit_default' : 'missing'
            : 'unreadable'
        }
      }
    }

    profiles.push({
      profile: 'profile-' + String(profileIndex).padStart(2, '0'),
      localName,
      type: entry.type,
      isCurrent: Boolean(index.current && entry.id === index.current),
      hasSubscriptionUrl: entry.hasSubscriptionUrl,
      hasAgeSecretKey: entry.hasAgeSecretKey,
      fileState,
      ...(structure.state === 'readable' ? {
        proxyCount: structure.proxyCount,
        vlessCount: structure.vlessCount,
        proxyTypeCounts: structure.proxyTypeCounts,
        proxyProviderDefinitionCount: structure.proxyProviderDefinitionCount,
        proxyProviderTypeCounts: structure.proxyProviderTypeCounts,
        proxyGroupCount: structure.proxyGroupCount,
        smartGroupCount: structure.smartGroupCount,
        proxyGroupTypeCounts: structure.proxyGroupTypeCounts,
        proxyGroupDetails: structure.proxyGroupDetails,
      } : {}),
    })
  }

  return {
    state: 'available',
    summary: {
      profileCount: index.items.length,
      remoteProfileCount: index.items.filter((entry) => entry.type === 'remote').length,
      profilesWithSubscriptionUrl: index.items.filter((entry) => entry.hasSubscriptionUrl).length,
      ageKeyConfiguredCount: index.items.filter((entry) => entry.hasAgeSecretKey).length,
      currentProfileIndex: profiles.find((entry) => entry.isCurrent)?.profile ?? null,
      currentProfileReferencePresent: Boolean(index.current),
      currentProfileMatchesSavedItem: profiles.some((entry) => entry.isCurrent),
      inspectedProfileCount: profiles.length,
      readableProfileCount: profiles.filter((entry) => entry.fileState === 'readable').length,
      encryptedProfileCount: profiles.filter((entry) => entry.fileState === 'age_encrypted').length,
      missingProfileFileCount: profiles.filter((entry) => entry.fileState === 'missing').length,
      truncated: index.truncated,
    },
    profiles,
  }
}

function emptySummary() {
  return {
    profileCount: 0,
    remoteProfileCount: 0,
    profilesWithSubscriptionUrl: 0,
    ageKeyConfiguredCount: 0,
    currentProfileIndex: null,
    currentProfileReferencePresent: false,
    currentProfileMatchesSavedItem: false,
    inspectedProfileCount: 0,
    readableProfileCount: 0,
    encryptedProfileCount: 0,
    missingProfileFileCount: 0,
    truncated: false,
  }
}
