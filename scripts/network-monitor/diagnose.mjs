import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import http from 'node:http'
import process from 'node:process'
import { getProxyMap, normalizeMihomoVersion, parsePipePath, summarizeProxyProviders, summarizeProxyTopology } from './core.mjs'

const execFileAsync = promisify(execFile)
const PIPE_DISCOVERY_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$items = Get-CimInstance Win32_Process |
  Where-Object { $_.Name -in @('mihomo-smart.exe', 'mihomo.exe', 'mihomo-alpha.exe') } |
  ForEach-Object {
    $match = [regex]::Match([string]$_.CommandLine, '(?i)-ext-ctl-pipe(?:\s+|=)\s*"?([^"\s]+)')
    if ($match.Success) {
      [pscustomobject]@{ Name = $_.Name; ProcessId = [int]$_.ProcessId; PipePath = $match.Groups[1].Value }
    }
  }
if ($items) { ConvertTo-Json -InputObject @($items) -Compress -Depth 3 } else { '[]' }
`

function requestJson(pipePath, requestPath, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      socketPath: pipePath,
      path: requestPath,
      method: 'GET',
      headers: { Host: 'localhost', Accept: 'application/json' },
      timeout: timeoutMs,
    }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => { body += chunk })
      response.on('end', () => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error(`Mihomo API returned HTTP ${response.statusCode} for ${requestPath.split('/')[1] ?? 'endpoint'}`))
          return
        }
        try { resolve(JSON.parse(body)) }
        catch { reject(new Error('Mihomo API returned invalid JSON.')) }
      })
    })
    request.on('timeout', () => request.destroy(new Error('Timed out reading local Mihomo API.')))
    request.on('error', reject)
    request.end()
  })
}

async function discoverCoreProcesses() {
  if (process.platform !== 'win32') throw new Error('This diagnostic is for Windows and Clash Party.')
  const powershell = `${process.env.SystemRoot || 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
  const result = await execFileAsync(powershell, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', PIPE_DISCOVERY_SCRIPT,
  ], { windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024 })
  const parsed = JSON.parse(result.stdout.trim() || '[]')
  const items = Array.isArray(parsed) ? parsed : [parsed]
  return items
    .map((item) => ({ name: String(item.Name ?? ''), pipePath: parsePipePath(`-ext-ctl-pipe ${item.PipePath ?? ''}`) }))
    .filter((item) => item.pipePath)
    .sort((a, b) => Number(b.name === 'mihomo-smart.exe') - Number(a.name === 'mihomo-smart.exe'))
}

async function inspectProcess(candidate) {
  const versionPayload = await requestJson(candidate.pipePath, '/version')
  const [proxiesPayload, providersPayload] = await Promise.all([
    requestJson(candidate.pipePath, '/proxies'),
    requestJson(candidate.pipePath, '/providers/proxies').catch(() => null),
  ])
  const proxyMap = getProxyMap(proxiesPayload)
  const weightsByGroup = {}
  for (const [groupName, item] of Object.entries(proxyMap)) {
    const isSmart = String(item?.type ?? '').toLowerCase() === 'smart' || /smart\s*group/i.test(groupName)
    if (!isSmart) continue
    try {
      const weights = await requestJson(candidate.pipePath, `/group/${encodeURIComponent(groupName)}/weights`)
      if (weights && typeof weights === 'object') weightsByGroup[groupName] = weights
    } catch {
      // Keep the core and topology result visible if the optional Smart extension is unavailable.
    }
  }
  return {
    coreProcess: candidate.name,
    version: normalizeMihomoVersion(versionPayload),
    topology: summarizeProxyTopology(proxiesPayload, weightsByGroup),
    providerInventory: summarizeProxyProviders(providersPayload, proxiesPayload, weightsByGroup),
  }
}

async function main() {
  const candidates = await discoverCoreProcesses()
  if (candidates.length === 0) {
    throw new Error('没有找到带 -ext-ctl-pipe 参数的 Mihomo 进程。请确认 Clash Party 正在运行且 Smart Core 已启用。')
  }

  const errors = []
  for (const candidate of candidates) {
    try {
      const report = await inspectProcess(candidate)
      console.log('ALAXEE_NETWORK_ROUTE_DIAGNOSTIC')
      console.log(JSON.stringify({
        status: 'read_only_success',
        client: 'Clash Party v2.0.4 (user-reported)',
        ...report,
        actionsTaken: [],
        speedTestPerformed: false,
        credentialsRead: false,
        configModified: false,
      }, null, 2))
      return
    } catch (error) {
      errors.push(`${candidate.name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  throw new Error(`找到 Mihomo 进程，但无法通过本机命名管道读取只读 API：${errors.join('；')}`)
}

main().catch((error) => {
  console.error(`网络监测只读诊断失败：${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
