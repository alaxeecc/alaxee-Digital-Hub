import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import http from 'node:http'
import process from 'node:process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createLocalProviderMap, getProxyMap, normalizeMihomoVersion, parsePipePathsFromLog, summarizeProxyProviders, summarizeProxyTopology } from './core.mjs'
import { inspectPortableProfileStore } from './profile-inventory.mjs'

const execFileAsync = promisify(execFile)
const PIPE_DISCOVERY_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
$results = [System.Collections.Generic.List[object]]::new()
$coreProcesses = @(Get-CimInstance Win32_Process |
  Where-Object { $_.Name -in @('mihomo-smart.exe', 'mihomo.exe', 'mihomo-alpha.exe') })

$shortcutRoots = @(
  (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'),
  (Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs')
)
$shortcutFiles = @()
foreach ($shortcutRoot in $shortcutRoots) {
  if (Test-Path -LiteralPath $shortcutRoot) {
    $shortcutFiles += @(Get-ChildItem -LiteralPath $shortcutRoot -Filter '*Clash*Party*.lnk' -File -Recurse -ErrorAction SilentlyContinue)
  }
}
$shell = $null
if ($shortcutFiles.Count -gt 0) {
  try { $shell = New-Object -ComObject WScript.Shell } catch { $shell = $null }
}

foreach ($core in $coreProcesses) {
  $parent = Get-CimInstance Win32_Process -Filter "ProcessId = $($core.ParentProcessId)" -ErrorAction SilentlyContinue
  $parentExe = [string]$parent.ExecutablePath
  $portableDataDir = $null
  if ($parentExe -and (Test-Path -LiteralPath $parentExe)) {
    $parentAppRoot = Split-Path -Parent $parentExe
    $portableMarker = Join-Path $parentAppRoot 'PORTABLE'
    $portableDataCandidate = Join-Path $parentAppRoot 'data'
    if ((Test-Path -LiteralPath $portableMarker) -and
        (Test-Path -LiteralPath $portableDataCandidate -PathType Container)) {
      $portableDataDir = $portableDataCandidate
    }
  }


  # If CIM exposes the pipe but hides the executable path, resolve the Portable
  # root from the one matching Clash Party shortcut. Require a unique install.
  if (-not $portableDataDir -and $shell) {
    $portableCandidates = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($shortcutFile in $shortcutFiles) {
      try {
        $shortcut = $shell.CreateShortcut($shortcutFile.FullName)
        $target = [string]$shortcut.TargetPath
        if (-not $target) { continue }
        if ($parentExe -and $target -ine $parentExe) { continue }
        $roots = @()
        if ($shortcut.WorkingDirectory) { $roots += [string]$shortcut.WorkingDirectory }
        $targetDirectory = Split-Path -Parent $target
        if ($targetDirectory) { $roots += $targetDirectory }
        foreach ($root in ($roots | Select-Object -Unique)) {
          $marker = Join-Path $root 'PORTABLE'
          $data = Join-Path $root 'data'
          $coreBinary = Join-Path $root 'resources\sidecar\mihomo-smart.exe'
          if ((Test-Path -LiteralPath $marker) -and
              (Test-Path -LiteralPath (Join-Path $data 'profile.yaml') -PathType Leaf) -and
              (Test-Path -LiteralPath $coreBinary -PathType Leaf)) {
            [void]$portableCandidates.Add($data)
          }
        }
      } catch {}
    }
    if ($portableCandidates.Count -eq 1) {
      $portableDataDir = @($portableCandidates)[0]
    }
  }

  $directMatch = [regex]::Match([string]$core.CommandLine, '(?i)-ext-ctl-pipe(?:\s+|=)\s*"?([^"\s]+)')
  if ($directMatch.Success -and $portableDataDir) {
    $directPipe = $directMatch.Groups[1].Value
    if ($directPipe -match '^\\\\\.\\pipe\\MihomoParty\\mihomo-(admin|user)-') {
      $results.Add([pscustomobject]@{
        Name = [string]$core.Name
        ProcessId = [int]$core.ProcessId
        PipePath = $directPipe
        SourceRank = 0
        LastWriteUtc = ''
        PortableDataDir = $portableDataDir
      })
      continue
    }
  }

  # Some Windows builds do not expose CommandLine through CIM. In that case,
  # resolve only the current core's Clash Party parent and its Start Menu shortcut.
  $parent = Get-CimInstance Win32_Process -Filter "ProcessId = $($core.ParentProcessId)" -ErrorAction SilentlyContinue
  $parentExe = [string]$parent.ExecutablePath
  $appRoots = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)

  if ($parentExe -and (Test-Path -LiteralPath $parentExe)) {
    [void]$appRoots.Add((Split-Path -Parent $parentExe))
  }

  if ($shell) {
    foreach ($shortcutFile in $shortcutFiles) {
      try {
        $shortcut = $shell.CreateShortcut($shortcutFile.FullName)
        $target = [string]$shortcut.TargetPath
        if (-not $target) { continue }
        if ($parentExe -and $target -ine $parentExe) { continue }

        if ($shortcut.WorkingDirectory -and (Test-Path -LiteralPath $shortcut.WorkingDirectory)) {
          [void]$appRoots.Add([string]$shortcut.WorkingDirectory)
        }
        $targetDirectory = Split-Path -Parent $target
        if ($targetDirectory -and (Test-Path -LiteralPath $targetDirectory)) {
          [void]$appRoots.Add($targetDirectory)
        }
      } catch {
        # Ignore shortcuts that cannot be resolved; continue with the parent executable path.
      }
    }
  }

  if (-not $portableDataDir) {
    foreach ($appRoot in $appRoots) {
      $portableMarker = Join-Path $appRoot 'PORTABLE'
      $portableDataCandidate = Join-Path $appRoot 'data'
      if ((Test-Path -LiteralPath $portableMarker) -and
          (Test-Path -LiteralPath $portableDataCandidate -PathType Container)) {
        $portableDataDir = $portableDataCandidate
        break
      }
    }
  }

  $logDirectories = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
  foreach ($appRoot in $appRoots) {
    foreach ($relativeLogPath in @('data\logs', 'portable\data\logs', 'resources\data\logs')) {
      $logDirectory = Join-Path $appRoot $relativeLogPath
      if (Test-Path -LiteralPath $logDirectory) {
        [void]$logDirectories.Add($logDirectory)
      }
    }
  }

  $logFiles = @()
  foreach ($logDirectory in $logDirectories) {
    $logFiles += @(Get-ChildItem -LiteralPath $logDirectory -File -ErrorAction SilentlyContinue |
      Where-Object { $_.Extension -in @('.log', '.txt') })
  }
  $logFiles = @($logFiles | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 20)

  foreach ($logFile in $logFiles) {
    $logMatches = @(Select-String -LiteralPath $logFile.FullName -SimpleMatch -Pattern 'Using IPC path:' -ErrorAction SilentlyContinue |
      Select-Object -Last 5)
    foreach ($logMatch in $logMatches) {
      $line = [string]$logMatch.Line
      $markerIndex = $line.IndexOf('Using IPC path:', [System.StringComparison]::OrdinalIgnoreCase)
      if ($markerIndex -lt 0) { continue }
      $rawPipe = $line.Substring($markerIndex + 'Using IPC path:'.Length).Trim()
      $pipePath = ($rawPipe -split '\s+')[0].Trim('"', "'", ',', ';')
      if ($portableDataDir -and $pipePath -match '^\\\\\.\\pipe\\MihomoParty\\mihomo-(admin|user)-') {
        $results.Add([pscustomobject]@{
          Name = [string]$core.Name
          ProcessId = [int]$core.ProcessId
          PipePath = $pipePath
          SourceRank = 1
          LastWriteUtc = $logFile.LastWriteTimeUtc.ToString('o')
          PortableDataDir = $portableDataDir
        })
      }
    }
  }
}

$items = @(
  $results |
    Sort-Object @{ Expression = 'PipePath'; Ascending = $true },
                @{ Expression = 'SourceRank'; Ascending = $true },
                @{ Expression = 'LastWriteUtc'; Descending = $true } |
    Group-Object PipePath |
    ForEach-Object { $_.Group | Select-Object -First 1 }
)
if ($items.Count -gt 0) { ConvertTo-Json -InputObject $items -Compress -Depth 3 } else { '[]' }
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

export async function discoverCoreProcesses() {
  if (process.platform !== 'win32') throw new Error('This diagnostic is for Windows and Clash Party.')
  const powershell = `${process.env.SystemRoot || 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
  const result = await execFileAsync(powershell, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', PIPE_DISCOVERY_SCRIPT,
  ], { windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024 })
  const parsed = JSON.parse(result.stdout.trim() || '[]')
  const items = Array.isArray(parsed) ? parsed : [parsed]
  return items
    .map((item) => ({
      name: String(item.Name ?? ''),
      processId: Number(item.ProcessId ?? 0),
      pipePath: parsePipePathsFromLog('Using IPC path: ' + String(item.PipePath ?? ''))[0] ?? null,
      sourceRank: Number(item.SourceRank ?? 1),
      lastWriteUtc: String(item.LastWriteUtc ?? ''),
      portableDataDir: String(item.PortableDataDir ?? ''),
    }))
    .filter((item) => item.pipePath)
    .sort((a, b) =>
      Number(b.name === 'mihomo-smart.exe') - Number(a.name === 'mihomo-smart.exe') ||
      a.sourceRank - b.sourceRank ||
      b.lastWriteUtc.localeCompare(a.lastWriteUtc),
    )
    .sort((a, b) => Number(b.name === 'mihomo-smart.exe') - Number(a.name === 'mihomo-smart.exe'))
}

export async function inspectProcess(candidate) {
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
  const profileStore = await inspectPortableProfileStore(candidate.portableDataDir)
  return {
    coreProcess: candidate.name,
    version: normalizeMihomoVersion(versionPayload),
    topology: summarizeProxyTopology(proxiesPayload, weightsByGroup),
    providerInventory: summarizeProxyProviders(providersPayload, proxiesPayload, weightsByGroup),
    profileInventory: { state: profileStore.state, summary: profileStore.summary },
    localProviderMap: createLocalProviderMap(providersPayload, proxiesPayload),
    localProfileInventory: profileStore.profiles,
  }
}

async function main() {
  const candidates = await discoverCoreProcesses()
  if (candidates.length === 0) {
    throw new Error('未能从 Mihomo 进程参数或匹配的 Clash Party Portable 日志中找到有效 IPC 管道。请确认 Clash Party 正在运行且 Smart Core 已启用。')
  }

  const errors = []
  for (const candidate of candidates) {
    try {
      const report = await inspectProcess(candidate)
      const { localProviderMap, localProfileInventory, ...publicReport } = report
      if (process.argv.includes('--show-local-provider-map')) {
        console.error('ALAXEE_LOCAL_PROVIDER_MAP — local terminal only; do not share raw names')
        console.error(JSON.stringify(localProviderMap, null, 2))
        console.error('ALAXEE_LOCAL_PROFILE_INVENTORY — local terminal only; saved profiles and structural counts')
        console.error(JSON.stringify({ state: report.profileInventory.state, ...report.profileInventory.summary, profiles: localProfileInventory }, null, 2))
      }
      console.log('ALAXEE_NETWORK_ROUTE_DIAGNOSTIC')
      console.log(JSON.stringify({
        status: 'read_only_success',
        client: 'Clash Party v2.0.4 (user-reported)',
        ...publicReport,
        actionsTaken: [],
        speedTestPerformed: false,
        secretValuesEmitted: false,
        rawProfileContentEmitted: false,
        configModified: false,
      }, null, 2))
      return
    } catch (error) {
      errors.push(`${candidate.name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  throw new Error(`找到 Mihomo 进程，但无法通过本机命名管道读取只读 API：${errors.join('；')}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`网络监测只读诊断失败：${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}
