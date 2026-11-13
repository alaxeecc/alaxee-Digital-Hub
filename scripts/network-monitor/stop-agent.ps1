[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$stateDirectory = Join-Path $env:LOCALAPPDATA 'ALAXEE\NetworkMonitor'
$pidFile = Join-Path $stateDirectory 'agent.pid'
if (-not (Test-Path -LiteralPath $pidFile)) {
  Write-Output 'ALAXEE_NETWORK_MONITOR_NOT_RUNNING'
  exit 0
}

$savedPid = 0
if (-not [int]::TryParse((Get-Content -LiteralPath $pidFile -Raw).Trim(), [ref]$savedPid) -or $savedPid -le 0) {
  Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
  throw 'The stored monitor PID is invalid; no process was stopped.'
}

$process = Get-CimInstance Win32_Process -Filter "ProcessId = $savedPid" -ErrorAction SilentlyContinue
$agentScript = Join-Path $PSScriptRoot 'agent.mjs'
if (-not $process) {
  Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
  Write-Output 'ALAXEE_NETWORK_MONITOR_ALREADY_EXITED'
  exit 0
}
if (-not $process.CommandLine -or -not $process.CommandLine.Contains($agentScript)) {
  throw 'The stored PID no longer belongs to this ALAXEE Network Monitor. No process was stopped.'
}

try {
  $null = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:17438/v1/shutdown' -TimeoutSec 8
} catch {
  throw 'Graceful shutdown could not be requested. The agent was not force-killed, to avoid leaving its EdgeTunnel Core child running.'
}

$exited = $false
for ($attempt = 0; $attempt -lt 45; $attempt++) {
  Start-Sleep -Milliseconds 250
  $remaining = Get-CimInstance Win32_Process -Filter "ProcessId = $savedPid" -ErrorAction SilentlyContinue
  if (-not $remaining) { $exited = $true; break }
}
if (-not $exited) { throw 'Graceful shutdown was requested but process exit could not be confirmed; no force kill was performed.' }
Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
Write-Output 'ALAXEE_NETWORK_MONITOR_STOPPED'
Write-Output ("Stopped only verified ALAXEE agent PID {0}; its EdgeTunnel Core child was shut down gracefully." -f $savedPid)
