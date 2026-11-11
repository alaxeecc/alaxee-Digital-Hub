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

function leafTypes(name, map, seen = new Set()) {
  if (seen.has(name)) return new Set()
  seen.add(name)
  const item = map[name]
  if (!record(item)) return new Set()
  const children = Array.isArray(item.all) ? item.all.filter((value) => typeof value === 'string') : []
  if (children.length === 0) return new Set([normalType(item.type)])
  const found = new Set()
  for (const child of children) {
    for (const type of leafTypes(child, map, seen)) found.add(type)
  }
  return found
}

/**
 * Build a privacy-safe topology summary. `weightsByGroup` is keyed by the
 * original (local-only) Smart group name; raw names are never returned.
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
      label: `Cloudflare Smart ${index + 1}`,
      type: String(item.type ?? 'unknown'),
      memberCount: Array.isArray(item.all) ? item.all.length : 0,
      hasCurrentSelection: typeof item.now === 'string' && item.now.length > 0,
      weightsAvailable: Boolean(weights),
      topWeights,
    }
  })

  const vlessEntries = entries.filter(([name, item]) => isVless(item) && !Array.isArray(item.all))
  const vlessNodes = vlessEntries.map(([, item], index) => ({
    label: `VLESS ${index + 1}`,
    type: String(item.type ?? 'VLESS'),
  }))

  const routeSelectors = entries
    .filter(([, item]) => isSelector(item) && Array.isArray(item.all))
    .map(([, item], index) => {
      const options = item.all.filter((value) => typeof value === 'string')
      const smartChoices = options.filter((option) => smartNames.has(option))
      const vlessChoices = options.filter((option) => !smartNames.has(option) && leafTypes(option, map).has('vless'))
      const currentSelection = typeof item.now === 'string' ? item.now : ''
      const currentSelectionKind = smartNames.has(currentSelection)
        ? 'cloudflare-smart'
        : vlessChoices.includes(currentSelection) || leafTypes(currentSelection, map).has('vless')
          ? 'vless'
          : currentSelection ? 'other' : 'unknown'
      return {
        label: `Selector ${index + 1}`,
        optionCount: options.length,
        smartChoicesCount: smartChoices.length,
        vlessChoicesCount: vlessChoices.length,
        currentSelectionKind,
        canCompareSmartAndVless: smartChoices.length > 0 && vlessChoices.length > 0,
      }
    })

  const comparisonSelectors = routeSelectors.filter((group) => group.canCompareSmartAndVless)
  return {
    smartGroups,
    vlessNodes,
    routeSelectors,
    comparisonReady: comparisonSelectors.length > 0,
    comparisonSelectors,
    note: comparisonSelectors.length > 0
      ? '发现同时包含 Cloudflare Smart 和 VLESS 的现有选择组；仍需在本机验证临时切换和恢复行为。'
      : '未发现可安全复用的共同选择组；当前只完成只读识别，不会修改配置或切换节点。',
  }
}

export function normalizeMihomoVersion(payload) {
  if (!record(payload)) return null
  const version = typeof payload.version === 'string' ? payload.version.trim() : ''
  const premium = typeof payload.premium === 'boolean' ? payload.premium : null
  const meta = typeof payload.meta === 'boolean' ? payload.meta : null
  return { version: version || null, premium, meta }
}
