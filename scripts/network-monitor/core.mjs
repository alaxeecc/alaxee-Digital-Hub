const REDACT_PATTERNS = [
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
  /(?:uuid|password|token|secret|key)\s*[:=]\s*[^\s,;]+/gi,
  /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi,
]

export function parsePipePath(commandLine) {
  if (typeof commandLine !== 'string' || !commandLine.trim()) return null
  const match = commandLine.match(/(?:^|\s)-ext-ctl-pipe(?:\s+|=)\s*"?([^"\s]+)/i)
  const candidate = match?.[1]?.trim()
  return candidate && /^\\\\\.\\pipe\\MihomoParty\\mihomo-(?:admin|user)-/i.test(candidate)
    ? candidate
    : null
}


/**
 * Extract validated Clash Party IPC paths from Portable app log lines.
 * The returned pipe paths are local-only inputs to the named-pipe client.
 */
export function parsePipePathsFromLog(logText) {
  if (typeof logText !== 'string' || !logText) return []
  const paths = new Set()
  for (const line of logText.split(/\r?\n/)) {
    const marker = /Using IPC path:\s*(.+)$/i.exec(line)
    if (!marker) continue
    const rawPath = marker[1].trim().replace(/^["']|["']$/g, '')
    const candidate = parsePipePath('-ext-ctl-pipe "' + rawPath + '"')
    if (candidate) paths.add(candidate)
  }
  return [...paths]
}

export function sanitizeProxyName(value) {
  if (typeof value !== 'string') return ''
  let result = value.trim()
  for (const pattern of REDACT_PATTERNS) result = result.replace(pattern, '[redacted]')
  return result.slice(0, 72)
}

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
}

function normalType(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[^a-z]/g, '')
}

export function getProxyMap(payload) {
  if (record(payload?.proxies)) return payload.proxies
  if (record(payload)) return payload
  return {}
}

function childNames(item) {
  return Array.isArray(item?.all)
    ? item.all.filter((value) => typeof value === 'string')
    : []
}

function isSmartGroup(name, item) {
  return normalType(item?.type) === 'smart' || /smart\s*group/i.test(String(name))
}

function isVless(item) {
  return normalType(item?.type).includes('vless')
}

function isSelector(item) {
  const type = normalType(item?.type)
  return type === 'select' || type === 'selector'
}

function normalizeWeightEntries(payload) {
  if (Array.isArray(payload)) {
    return payload.flatMap((item) => {
      if (!record(item)) return []
      const name = typeof item.Name === 'string' ? item.Name
        : typeof item.name === 'string' ? item.name : null
      const weight = Number(item.Weight ?? item.weight)
      return name && Number.isFinite(weight) ? [{ name, weight }] : []
    })
  }
  if (!record(payload)) return []
  if (Array.isArray(payload.weights)) return normalizeWeightEntries(payload.weights)
  if (record(payload.weights)) return normalizeWeightEntries(payload.weights)
  return Object.entries(payload).flatMap(([name, rawWeight]) => {
    const weight = Number(rawWeight)
    return Number.isFinite(weight) ? [{ name, weight }] : []
  })
}

function collectDescendants(root, map) {
  const result = new Set()

  function visit(name) {
    if (result.has(name)) return
    result.add(name)
    for (const child of childNames(map[name])) visit(child)
  }

  visit(root)
  return result
}

function collectLeafNames(root, map, terminalNames = new Set()) {
  const leaves = new Set()
  const visited = new Set()

  function visit(name) {
    if (visited.has(name)) return
    visited.add(name)
    const children = childNames(map[name])
    if (children.length === 0) {
      if (record(map[name]) || terminalNames.has(name)) leaves.add(name)
      return
    }
    for (const child of children) visit(child)
  }

  visit(root)
  return leaves
}

/**
 * Build a privacy-safe topology summary. weightsByGroup is keyed by the
 * original (local-only) Smart group name; raw names are never returned.
 *
 * A selector is comparison-ready only when the Smart choice and the direct
 * VLESS choice reach different underlying VLESS leaf nodes. Different
 * selector entries that resolve to the same leaf are one route, not two.
 */
export function summarizeProxyTopology(payload, weightsByGroup = {}) {
  const map = getProxyMap(payload)
  const entries = Object.entries(map).filter(([name, item]) => typeof name === 'string' && record(item))
  const smartEntries = entries.filter(([name, item]) => isSmartGroup(name, item))
  const smartNames = new Set(smartEntries.map(([name]) => name))

  const smartGroups = smartEntries.map(([name, item], index) => {
    const weights = normalizeWeightEntries(weightsByGroup[name])
    const topWeights = weights
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 5)
      .map((entry, weightIndex) => ({ rank: weightIndex + 1, weight: entry.weight }))
    return {
      label: 'Cloudflare Smart ' + (index + 1),
      type: String(item.type ?? 'unknown'),
      memberCount: childNames(item).length,
      hasCurrentSelection: typeof item.now === 'string' && item.now.length > 0,
      weightsAvailable: weights.length > 0,
      topWeights,
    }
  })

  const vlessLeafNames = new Set(
    entries
      .filter(([, item]) => isVless(item) && childNames(item).length === 0)
      .map(([name]) => name),
  )

  const smartMemberVlessNames = new Set()
  for (const smartName of smartNames) {
    for (const leafName of collectLeafNames(smartName, map)) {
      if (vlessLeafNames.has(leafName)) smartMemberVlessNames.add(leafName)
    }
  }

  const independentVlessNames = new Set(
    [...vlessLeafNames].filter((name) => !smartMemberVlessNames.has(name)),
  )

  const vlessNodes = [...vlessLeafNames].map((_, index) => ({
    label: 'VLESS ' + (index + 1),
    type: 'VLESS',
  }))

  const routeSelectors = entries
    .filter(([, item]) => isSelector(item) && childNames(item).length > 0)
    .map(([, item], index) => {
      const options = childNames(item).map((name) => {
        const descendants = collectDescendants(name, map)
        const leaves = collectLeafNames(name, map)
        const hasSmartGroup = [...descendants].some((value) => smartNames.has(value))
        const sharedVlessCount = [...leaves]
          .filter((value) => smartMemberVlessNames.has(value)).length
        const independentVlessCount = [...leaves]
          .filter((value) => independentVlessNames.has(value)).length

        return {
          name,
          hasSmartGroup,
          sharedVlessCount,
          independentVlessCount,
        }
      })

      const smartChoices = options.filter((option) => option.hasSmartGroup)
      const vlessChoices = options.filter((option) =>
        !option.hasSmartGroup && option.independentVlessCount > 0)
      const sharedVlessChoices = options.filter((option) =>
        !option.hasSmartGroup &&
        option.sharedVlessCount > 0 &&
        option.independentVlessCount === 0)
      const mixedChoices = options.filter((option) =>
        option.hasSmartGroup && option.independentVlessCount > 0)

      const currentSelection = typeof item.now === 'string' ? item.now : ''
      const currentOption = options.find((option) => option.name === currentSelection)
      const currentSelectionKind = !currentSelection
        ? 'unknown'
        : currentOption?.hasSmartGroup && currentOption.independentVlessCount > 0
          ? 'mixed'
          : currentOption?.hasSmartGroup
            ? 'cloudflare-smart'
            : currentOption?.independentVlessCount > 0
              ? 'vless'
              : currentOption?.sharedVlessCount > 0
                ? 'vless-shared-with-smart'
                : 'other'

      return {
        label: 'Selector ' + (index + 1),
        optionCount: options.length,
        smartChoicesCount: smartChoices.length,
        vlessChoicesCount: vlessChoices.length,
        sharedVlessChoicesCount: sharedVlessChoices.length,
        mixedChoicesCount: mixedChoices.length,
        currentSelectionKind,
        canCompareSmartAndVless: smartChoices.length > 0 && vlessChoices.length > 0,
      }
    })

  const comparisonSelectors = routeSelectors.filter((group) => group.canCompareSmartAndVless)
  const comparisonReady = comparisonSelectors.length > 0
  const note = comparisonReady
    ? '发现同时包含底层节点互不重叠的 Cloudflare Smart 和 VLESS 路线的选择组；仍需验证本机测速与恢复行为。'
    : smartMemberVlessNames.size > 0 && independentVlessNames.size === 0
      ? 'Cloudflare Smart 与直连入口引用同一底层 VLESS 节点；当前只有一条实际线路，不能进行双线路对比。'
      : '未发现同时包含独立 Cloudflare Smart 和独立 VLESS 路线的现有选择组；不启用双线路切换。'

  return {
    smartGroups,
    vlessNodes,
    vlessNodeCount: vlessLeafNames.size,
    smartMemberVlessNodeCount: smartMemberVlessNames.size,
    independentVlessNodeCount: independentVlessNames.size,
    routeSelectors,
    comparisonReady,
    comparisonSelectors,
    note,
  }
}

export function normalizeMihomoVersion(payload) {
  if (!record(payload)) return null
  const version = typeof payload.version === 'string' ? payload.version.trim() : ''
  const premium = typeof payload.premium === 'boolean' ? payload.premium : null
  const meta = typeof payload.meta === 'boolean' ? payload.meta : null
  return { version: version || null, premium, meta }
}


function proxyProviderMap(payload) {
  return record(payload?.providers) ? payload.providers : {}
}


/**
 * Return a local-only mapping so the owner can identify which anonymous
 * provider ID belongs to each configured subscription. Never include this
 * object in the normal diagnostic JSON or send it to cloud services.
 */
export function createLocalProviderMap(providerPayload, proxyPayload) {
  if (!record(providerPayload) || !record(providerPayload.providers)) {
    return { providers: [], smartMembership: [] }
  }

  const proxyMap = getProxyMap(proxyPayload)
  const entries = Object.entries(proxyProviderMap(providerPayload))
    .filter(([, provider]) => record(provider))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, provider], index) => {
      const nodes = Array.isArray(provider.proxies)
        ? provider.proxies.filter((node) => record(node) && typeof node.name === 'string')
        : []
      const terminalNodes = nodes.filter((node) => !isProviderGroupEntry(node, proxyMap))
      return {
        id: 'provider-' + String(index + 1).padStart(2, '0'),
        name,
        nodeNames: new Set(terminalNodes.map((node) => node.name)),
        provider,
        nodes,
        terminalNodes,
      }
    })

  const nameOwners = new Map()
  for (const entry of entries) {
    for (const nodeName of entry.nodeNames) {
      const owners = nameOwners.get(nodeName) ?? []
      owners.push(entry.id)
      nameOwners.set(nodeName, owners)
    }
  }
  const providersByName = new Map(entries.map((entry) => [entry.name, entry.id]))
  const allTerminalNames = new Set(nameOwners.keys())

  const providers = entries.map((entry) => {
    const provider = entry.provider
    const duplicates = [...entry.nodeNames]
      .filter((nodeName) => (nameOwners.get(nodeName)?.length ?? 0) > 1)
    return {
      id: entry.id,
      localName: sanitizeProxyName(entry.name),
      vehicleType: String(provider.vehicleType ?? provider.type ?? 'unknown').slice(0, 32),
      recordCount: entry.nodes.length,
      terminalNodeCount: entry.terminalNodes.length,
      vlessTerminalNodeCount: entry.terminalNodes.filter((node) => normalType(node.type) === 'vless').length,
      groupEntryCount: entry.nodes.length - entry.terminalNodes.length,
      duplicateNodeNameCount: duplicates.length,
      hasUpdatedAt: typeof provider.updatedAt === 'string' && provider.updatedAt.length > 0,
      hasSubscriptionInfo: Boolean(record(provider.subscriptionInfo)),
    }
  })

  const smartMembership = Object.entries(proxyMap)
    .filter(([name, item]) => record(item) && isSmartGroup(name, item))
    .map(([groupName], index) => ({
      label: 'Cloudflare Smart ' + (index + 1),
      members: [...collectLeafNames(groupName, proxyMap, allTerminalNames)].map((nodeName) => {
        const activeProxy = proxyMap[nodeName]
        const explicitProviderName = typeof activeProxy?.['provider-name'] === 'string'
          ? activeProxy['provider-name']
          : ''
        const explicitProviderId = explicitProviderName
          ? providersByName.get(explicitProviderName) ?? null
          : null
        const candidateProviderIds = nameOwners.get(nodeName) ?? []
        return {
          activeProxyPresent: Boolean(activeProxy),
          activeProxyProviderNameField: !activeProxy
            ? 'inactive'
            : !Object.prototype.hasOwnProperty.call(activeProxy, 'provider-name')
              ? 'missing'
              : explicitProviderName
                ? explicitProviderId ? 'matched' : 'unmatched'
                : 'empty',
          explicitProviderId,
          candidateProviderIds,
          candidateCount: candidateProviderIds.length,
        }
      }),
    }))

  return { providers, smartMembership }
}

const PROVIDER_GROUP_TYPES = new Set([
  'select', 'selector', 'smart', 'urltest', 'loadbalance', 'fallback', 'relay',
])

function isProviderGroupEntry(node, proxyMap) {
  const name = typeof node?.name === 'string' ? node.name : ''
  const mapped = name ? proxyMap[name] : null
  return Array.isArray(mapped?.all) || PROVIDER_GROUP_TYPES.has(normalType(node?.type))
}

function weightPayloadDiagnostics(payload) {
  const safeFieldNames = new Set([
    'Name', 'name', 'Weight', 'weight', 'Score', 'score',
    'Proxy', 'proxy', 'ProxyName', 'proxyName', 'Node', 'node',
  ])
  if (Array.isArray(payload)) {
    const first = record(payload[0]) ? Object.keys(payload[0]) : []
    return {
      responseShape: payload.length > 0 ? 'array' : 'empty-array',
      rawEntryCount: payload.length,
      entryFieldNames: first.filter((key) => safeFieldNames.has(key)).sort(),
    }
  }
  if (record(payload)) {
    if (Array.isArray(payload.weights)) return weightPayloadDiagnostics(payload.weights)
    if (record(payload.weights)) return weightPayloadDiagnostics(payload.weights)
    return {
      responseShape: Object.keys(payload).length > 0 ? 'object' : 'empty-object',
      rawEntryCount: Object.keys(payload).length,
      // Object keys may be raw proxy names; never include them in diagnostics.
      entryFieldNames: [],
    }
  }
  return {
    responseShape: payload == null ? 'missing' : 'other',
    rawEntryCount: 0,
    entryFieldNames: [],
  }
}

/**
 * Summarize every loaded proxy provider without returning provider names,
 * node labels, subscription URLs, hostnames, IPs or subscription metadata.
 * Smart membership is resolved against terminal proxy leaves, not nested
 * Selector/Smart group entries; optional weight response shape is diagnostic
 * metadata only and never exposes node names or raw values.
 */
export function summarizeProxyProviders(providerPayload, proxyPayload, weightsByGroup = {}) {
  if (!record(providerPayload) || !record(providerPayload.providers)) {
    return {
      state: 'unavailable',
      providerCount: 0,
      totalNodeCount: 0,
      totalLeafNodeCount: 0,
      providers: [],
      smartGroups: [],
      unmatchedSmartNodeCount: 0,
    }
  }

  const proxyMap = getProxyMap(proxyPayload)
  const providerEntries = Object.entries(proxyProviderMap(providerPayload))
    .filter(([, provider]) => record(provider))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, provider], index) => {
      const nodes = Array.isArray(provider.proxies)
        ? provider.proxies.filter((node) => record(node) && typeof node.name === 'string')
        : []
      const leafNodes = nodes.filter((node) => !isProviderGroupEntry(node, proxyMap))
      const typeCounts = {}
      const leafTypeCounts = {}
      let aliveCount = 0
      let deadCount = 0
      let unknownAliveCount = 0

      for (const node of nodes) {
        const type = String(node.type ?? 'unknown').slice(0, 32)
        typeCounts[type] = (typeCounts[type] ?? 0) + 1
        if (node.alive === true) aliveCount += 1
        else if (node.alive === false) deadCount += 1
        else unknownAliveCount += 1
      }

      for (const node of leafNodes) {
        const type = String(node.type ?? 'unknown').slice(0, 32)
        leafTypeCounts[type] = (leafTypeCounts[type] ?? 0) + 1
      }

      return {
        id: 'provider-' + String(index + 1).padStart(2, '0'),
        name,
        nodeNames: new Set(leafNodes.map((node) => node.name)),
        nodeCount: nodes.length,
        leafNodeCount: leafNodes.length,
        groupEntryCount: nodes.length - leafNodes.length,
        vehicleType: String(provider.vehicleType ?? provider.type ?? 'unknown').slice(0, 32),
        typeCounts,
        leafTypeCounts,
        aliveCount,
        deadCount,
        unknownAliveCount,
      }
    })

  const nameToProviders = new Map()
  const providersByName = new Map(providerEntries.map((provider) => [provider.name, provider]))
  for (const provider of providerEntries) {
    for (const nodeName of provider.nodeNames) {
      const matches = nameToProviders.get(nodeName) ?? []
      matches.push(provider)
      nameToProviders.set(nodeName, matches)
    }
  }

  function resolveNodeProvider(nodeName) {
    const activeProxy = proxyMap[nodeName]
    const explicitProviderName = typeof activeProxy?.['provider-name'] === 'string'
      ? activeProxy['provider-name']
      : ''
    if (explicitProviderName) {
      return {
        provider: providersByName.get(explicitProviderName) ?? null,
        ambiguous: false,
      }
    }
    const matches = nameToProviders.get(nodeName) ?? []
    return {
      provider: matches.length === 1 ? matches[0] : null,
      ambiguous: matches.length > 1,
    }
  }

  const providerTerminalNames = new Set(
    providerEntries.flatMap((provider) => [...provider.nodeNames]),
  )
  const smartGroups = Object.entries(proxyMap)
    .filter(([name, item]) => record(item) && isSmartGroup(name, item))
    .map(([groupName, group], index) => {
      const directMemberNames = new Set(childNames(group))
      // Provider members can be absent from /proxies when they are inactive.
      // Treat a referenced name as a leaf only when /providers/proxies proves
      // that it is a terminal node owned by a loaded provider.
      const leafMemberNames = collectLeafNames(groupName, proxyMap, providerTerminalNames)
      const weightsPayload = weightsByGroup[groupName]
      const weights = normalizeWeightEntries(weightsPayload)
      const weightDiagnostics = weightPayloadDiagnostics(weightsPayload)
      const weightedNames = new Set(weights.map((entry) => entry.name))
      const referencedNames = new Set([...leafMemberNames, ...weightedNames])
      const counts = new Map()
      let unmatchedCount = 0
      let ambiguousCount = 0

      for (const nodeName of referencedNames) {
        const resolution = resolveNodeProvider(nodeName)
        const provider = resolution.provider
        if (resolution.ambiguous) {
          ambiguousCount += 1
          continue
        }
        if (!provider) {
          unmatchedCount += 1
          continue
        }
        const entry = counts.get(provider.id) ?? {
          providerId: provider.id,
          memberNodeCount: 0,
          weightedNodeCount: 0,
        }
        if (leafMemberNames.has(nodeName)) entry.memberNodeCount += 1
        if (weightedNames.has(nodeName)) entry.weightedNodeCount += 1
        counts.set(provider.id, entry)
      }

      return {
        label: 'Cloudflare Smart ' + (index + 1),
        memberCount: directMemberNames.size,
        leafMemberCount: leafMemberNames.size,
        weightEntryCount: weights.length,
        weightResponseShape: weightDiagnostics.responseShape,
        weightRawEntryCount: weightDiagnostics.rawEntryCount,
        weightEntryFieldNames: weightDiagnostics.entryFieldNames,
        providers: [...counts.values()].sort((a, b) => a.providerId.localeCompare(b.providerId)),
        unmatchedNodeCount: unmatchedCount,
        ambiguousNodeCount: ambiguousCount,
        hasCurrentSelection: typeof group.now === 'string' && group.now.length > 0,
      }
    })

  const smartProviderIds = new Set(
    smartGroups.flatMap((group) => group.providers.map((provider) => provider.providerId)),
  )

  return {
    state: 'available',
    providerCount: providerEntries.length,
    totalNodeCount: providerEntries.reduce((total, provider) => total + provider.nodeCount, 0),
    totalLeafNodeCount: providerEntries.reduce((total, provider) => total + provider.leafNodeCount, 0),
    providers: providerEntries.map((provider) => ({
      id: provider.id,
      vehicleType: provider.vehicleType,
      nodeCount: provider.nodeCount,
      leafNodeCount: provider.leafNodeCount,
      groupEntryCount: provider.groupEntryCount,
      nodeTypes: provider.typeCounts,
      leafNodeTypes: provider.leafTypeCounts,
      aliveCount: provider.aliveCount,
      deadCount: provider.deadCount,
      unknownAliveCount: provider.unknownAliveCount,
      smartMemberPool: smartProviderIds.has(provider.id),
    })),
    smartGroups,
    unmatchedSmartNodeCount: smartGroups.reduce((total, group) => total + group.unmatchedNodeCount, 0),
    ambiguousSmartNodeCount: smartGroups.reduce((total, group) => total + group.ambiguousNodeCount, 0),
  }
}
