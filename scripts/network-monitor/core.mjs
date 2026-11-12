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

function collectLeafNames(root, map) {
  const leaves = new Set()
  const visited = new Set()

  function visit(name) {
    if (visited.has(name)) return
    visited.add(name)
    const children = childNames(map[name])
    if (children.length === 0) {
      if (record(map[name])) leaves.add(name)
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
    const weights = record(weightsByGroup[name]) ? weightsByGroup[name] : null
    const topWeights = weights
      ? Object.entries(weights)
        .filter(([, value]) => Number.isFinite(Number(value)))
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 5)
        .map(([, weight], weightIndex) => ({ rank: weightIndex + 1, weight: Number(weight) }))
      : []
    return {
      label: 'Cloudflare Smart ' + (index + 1),
      type: String(item.type ?? 'unknown'),
      memberCount: childNames(item).length,
      hasCurrentSelection: typeof item.now === 'string' && item.now.length > 0,
      weightsAvailable: Boolean(weights),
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
