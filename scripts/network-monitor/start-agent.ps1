[CmdletBinding()]
param(
  [switch]$InstallAutostart,
  [switch]$UninstallAutostart
)

$ErrorActionPreference = 'Stop'
$taskName = 'ALAXEE Network Monitor'

if ($InstallAutostart -and $UninstallAutostart) {
  throw 'Choose only one of -InstallAutostart or -UninstallAutostart.'
}

if ($UninstallAutostart) {
  $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  if ($task) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Output 'ALAXEE_NETWORK_MONITOR_AUTOSTART_REMOVED'
  } else {
    Write-Output 'ALAXEE_NETWORK_MONITOR_AUTOSTART_NOT_INSTALLED'
  }
  Write-Output 'The currently running Agent is not stopped by removing its login task.'
  return
}

if ($InstallAutostart) {
  $pwshPath = Join-Path $PSHOME 'pwsh.exe'
  if (-not (Test-Path -LiteralPath $pwshPath -PathType Leaf)) {
    throw 'Run this option from PowerShell 7 (pwsh.exe).'
  }
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
  $workspaceRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
  $arguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $PSCommandPath
  $action = New-ScheduledTaskAction -Execute $pwshPath -Argument $arguments -WorkingDirectory $workspaceRoot
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity
  $principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -Hidden
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Starts the loopback-only ALAXEE Network Monitor companion in the current user session.' -Force | Out-Null
  Start-ScheduledTask -TaskName $taskName

  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    Start-Sleep -Milliseconds 300
    try {
      $response = Invoke-RestMethod -Uri 'http://127.0.0.1:17439/v1/health' -TimeoutSec 2
      if ($response.state -eq 'ready') { $ready = $true; break }
    } catch {}
  }
  if (-not $ready) {
    throw 'The hidden logon task was registered but the Agent did not become ready. Inspect %LOCALAPPDATA%\ALAXEE\NetworkMonitor\agent-17439.stderr.log.'
  }
  Write-Output 'ALAXEE_NETWORK_MONITOR_AUTOSTART_INSTALLED'
  Write-Output 'Trigger: current Windows user logon; hidden; standard-user privileges.'
  Write-Output 'The Agent remains idle until an ALAXEE Start page opens a monitoring session.'
  return
}
$agentScript = Join-Path $PSScriptRoot 'agent.mjs'
$node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue
if (-not $node) { throw 'Node.js 22.12+ is required. Install or repair Node.js before starting the local monitor.' }
if (-not (Test-Path -LiteralPath $agentScript -PathType Leaf)) { throw 'agent.mjs was not found. Run this script from a complete ALAXEE Start checkout.' }

$versionText = (& $node.Source --version 2>$null | Select-Object -First 1)
if ($versionText -notmatch '^v(\d+)\.(\d+)\.(\d+)') { throw 'Could not read the Node.js version.' }
$major = [int]$Matches[1]
$minor = [int]$Matches[2]
$patch = [int]$Matches[3]
if (($major -lt 22) -or (($major -eq 22) -and (($minor -lt 12) -or (($minor -eq 12) -and ($patch -lt 0))))) {
  throw "Node.js 22.12+ is required. Current version: $versionText"
}

$stateDirectory = Join-Path $env:LOCALAPPDATA 'ALAXEE\NetworkMonitor'
New-Item -ItemType Directory -Path $stateDirectory -Force | Out-Null
$pidFile = Join-Path $stateDirectory 'agent.pid'
$stdoutLog = Join-Path $stateDirectory 'agent-17439.stdout.log'
$stderrLog = Join-Path $stateDirectory 'agent-17439.stderr.log'

if (Test-Path -LiteralPath $pidFile) {
  $savedPid = 0
  $legacyPidQuarantined = $false
  if ([int]::TryParse((Get-Content -LiteralPath $pidFile -Raw).Trim(), [ref]$savedPid) -and $savedPid -gt 0) {
    $existing = Get-CimInstance Win32_Process -Filter "ProcessId = $savedPid" -ErrorAction SilentlyContinue
    $legacyAgentScript = Join-Path $stateDirectory 'source-e2deb275\scripts\network-monitor\agent.mjs'
    if ($existing -and $existing.Name -eq 'node.exe' -and $existing.CommandLine -and
        $existing.CommandLine.IndexOf($legacyAgentScript, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
      # This historical Agent has undefined startSidecar()/stopSidecar() calls.
      # Preserve its PID and leave the process untouched on port 17438.
      $legacyPidFile = Join-Path $stateDirectory 'agent.legacy-e2deb275.pid'
      if (Test-Path -LiteralPath $legacyPidFile -PathType Leaf) {
        $recordedLegacyPid = 0
        if (-not [int]::TryParse((Get-Content -LiteralPath $legacyPidFile -Raw).Trim(), [ref]$recordedLegacyPid) -or
            $recordedLegacyPid -ne $savedPid) {
          throw 'A different legacy e2deb275 PID is already recorded; refusing to overwrite its recovery record.'
        }
        Remove-Item -LiteralPath $pidFile -Force
      } else {
        Move-Item -LiteralPath $pidFile -Destination $legacyPidFile
      }
      $legacyPidQuarantined = $true
    } elseif ($existing -and $existing.Name -eq 'node.exe' -and $existing.CommandLine -and
        $existing.CommandLine.Contains($agentScript)) {
      try {
        $response = Invoke-RestMethod -Uri 'http://127.0.0.1:17439/v1/health' -TimeoutSec 2
        if ($response.state -eq 'ready') {
          Write-Output 'ALAXEE_NETWORK_MONITOR_ALREADY_RUNNING'
          Write-Output ("PID: {0}" -f $savedPid)
          exit 0
        }
      } catch {}
    }
  }
  if (-not $legacyPidQuarantined) {
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
  }
}

try {
  $occupied = Get-NetTCPConnection -State Listen -LocalAddress '127.0.0.1' -LocalPort 17439 -ErrorAction SilentlyContinue
  if ($occupied) { throw 'Port 17439 is occupied by a process not verified as this ALAXEE Network Monitor.' }
} catch {
  if ($_.Exception.Message -match 'occupied by a process') { throw }
  # Get-NetTCPConnection may be unavailable on stripped Windows images; the agent
  # performs its own bind check and fails closed if the port is occupied.
}

Remove-Item -LiteralPath $stdoutLog,$stderrLog -Force -ErrorAction SilentlyContinue
$process = Start-Process -FilePath $node.Source -ArgumentList @('"' + $agentScript + '"') -WorkingDirectory (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog
Set-Content -LiteralPath $pidFile -Value ([string]$process.Id) -NoNewline -Encoding ascii

$ready = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  Start-Sleep -Milliseconds 300
  try {
    $response = Invoke-RestMethod -Uri 'http://127.0.0.1:17439/v1/health' -TimeoutSec 2
    if ($response.state -eq 'ready') { $ready = $true; break }
  } catch {}
  $process.Refresh()
  if ($process.HasExited) { break }
}
if (-not $ready) {
  $process.Refresh()
  if ($process.HasExited) {
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
    throw 'The local monitor did not start. Inspect the sanitized agent-17439.stderr.log in %LOCALAPPDATA%\ALAXEE\NetworkMonitor.'
  }
  throw 'The local monitor process is running but its loopback health endpoint did not become ready.'
}

Write-Output 'ALAXEE_NETWORK_MONITOR_STARTED'
Write-Output ("PID: {0}" -f $process.Id)
Write-Output 'Home can now connect to http://127.0.0.1:17439.'
Write-Output 'No Windows service was installed. Use -InstallAutostart to register hidden current-user logon startup.'
