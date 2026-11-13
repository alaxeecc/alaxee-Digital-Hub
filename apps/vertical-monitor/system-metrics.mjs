import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'

const execFileAsync = promisify(execFile)
const MIB = 1024 ** 2

function cpuCounters() {
  const cores = os.cpus()
  if (!cores.length) return null

  let total = 0
  let idle = 0
  for (const core of cores) {
    total += Object.values(core.times).reduce((sum, value) => sum + value, 0)
    idle += core.times.idle
  }
  return { total, idle, coreCount: cores.length }
}

export function calculateCpuUsage(previous, current) {
  if (!previous || !current || previous.coreCount !== current.coreCount) return null
  const total = current.total - previous.total
  const idle = current.idle - previous.idle
  if (total <= 0 || idle < 0 || idle > total) return null
  return Math.max(0, Math.min(100, (1 - idle / total) * 100))
}

function sensorGroup(sensor) {
  const identity = String(sensor?.parent ?? '') + ' ' + String(sensor?.identifier ?? '')
  if (/gpu|radeon|ati/i.test(identity)) return 'gpu'
  if (/cpu|amdcpu|intelcpu|processor/i.test(identity)) return 'cpu'
  return null
}

function sensorNumber(sensor) {
  if (sensor?.value === null || sensor?.value === undefined || sensor.value === '') return null
  const number = Number(sensor.value)
  return Number.isFinite(number) ? number : null
}

function pickSensor(rows, group, type, namePattern, requireNamedMatch = false) {
  const candidates = rows.filter((row) =>
    sensorGroup(row) === group &&
    String(row.sensorType ?? '').toLowerCase() === type
  )
  const preferred = candidates.filter((row) => namePattern.test(String(row.name ?? '')))
  const selected = preferred.length ? preferred : requireNamedMatch ? [] : candidates
  const values = selected.map(sensorNumber).filter((value) => value !== null)
  return values.length ? Math.max(...values) : null
}

export function deriveLibreHardwareMetrics(rows) {
  const sensors = Array.isArray(rows) ? rows : []
  const cpuTemperatureC = pickSensor(sensors, 'cpu', 'temperature', /package|tctl|tdie|core/i)
  const gpuTemperatureC = pickSensor(sensors, 'gpu', 'temperature', /gpu core|core/i)
  const gpuLoadPercent = pickSensor(sensors, 'gpu', 'load', /gpu core|d3d 3d|render|compute/i)
  const vramUsedMiB = pickSensor(sensors, 'gpu', 'smalldata', /d3d dedicated memory used|gpu memory used/i, true)
  const vramTotalMiB = pickSensor(sensors, 'gpu', 'smalldata', /gpu memory total|d3d dedicated memory total/i, true)

  return {
    cpuTemperatureC,
    gpuTemperatureC,
    gpuLoadPercent: gpuLoadPercent === null ? null : Math.max(0, Math.min(100, gpuLoadPercent)),
    vramUsedBytes: vramUsedMiB === null ? null : Math.round(vramUsedMiB * MIB),
    vramTotalBytes: vramTotalMiB === null ? null : Math.round(vramTotalMiB * MIB),
  }
}

const POWERSHELL_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
$sensors = @()
foreach ($namespace in @('root\LibreHardwareMonitor', 'root\OpenHardwareMonitor')) {
  try {
    $sensors = @(Get-CimInstance -Namespace $namespace -ClassName Sensor -ErrorAction Stop | Select-Object Name, SensorType, Value, Identifier, Parent)
    if ($sensors.Count -gt 0) { break }
  } catch { }
}
$gpuLoad = $null
try {
  $engines = @(Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction Stop)
  $totals = @{}
  foreach ($engine in $engines) {
    $match = [regex]::Match([string]$engine.Name, 'luid_(?<luid>.+?)_phys_(?<phys>\d+)_eng_(?<eng>\d+)_engtype_')
    if ($match.Success) {
      $key = $match.Groups['luid'].Value + '_' + $match.Groups['phys'].Value + '_' + $match.Groups['eng'].Value
      if (-not $totals.ContainsKey($key)) { $totals[$key] = 0.0 }
      $totals[$key] += [double]$engine.UtilizationPercentage
    }
  }
  if ($totals.Count -gt 0) {
    $gpuLoad = [math]::Min(100.0, [double](($totals.Values | Measure-Object -Maximum).Maximum))
  }
} catch { }
[pscustomobject]@{ sensors = @($sensors); gpuEngineLoadPercent = $gpuLoad } | ConvertTo-Json -Compress -Depth 5`

let hardwareCache = { sampledAt: 0, value: null }
let previousCpu = cpuCounters()

async function readWindowsHardware() {
  if (process.platform !== 'win32') return { sensors: [], gpuEngineLoadPercent: null }
  if (hardwareCache.value && Date.now() - hardwareCache.sampledAt < 8000) return hardwareCache.value

  const powershell = path.join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe',
  )
  try {
    const result = await execFileAsync(powershell, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', POWERSHELL_SCRIPT,
    ], { windowsHide: true, timeout: 6000, maxBuffer: 128 * 1024 })
    const parsed = JSON.parse(result.stdout.trim() || '{}')
    const rawSensors = Array.isArray(parsed.sensors)
      ? parsed.sensors
      : parsed.sensors ? [parsed.sensors] : []
    const value = {
      sensors: rawSensors.map((sensor) => ({
        name: String(sensor.Name ?? ''),
        sensorType: String(sensor.SensorType ?? ''),
        value: sensor.Value === null || sensor.Value === undefined || sensor.Value === ''
          ? null : Number(sensor.Value),
        identifier: String(sensor.Identifier ?? ''),
        parent: String(sensor.Parent ?? ''),
      })),
      gpuEngineLoadPercent: parsed.gpuEngineLoadPercent === null || parsed.gpuEngineLoadPercent === undefined
        ? null : Number(parsed.gpuEngineLoadPercent),
    }
    hardwareCache = { sampledAt: Date.now(), value }
    return value
  } catch {
    const value = { sensors: [], gpuEngineLoadPercent: null }
    hardwareCache = { sampledAt: Date.now(), value }
    return value
  }
}

export async function getSystemMetrics(sampledAt = Date.now()) {
  const currentCpu = cpuCounters()
  const cpuUsagePercent = calculateCpuUsage(previousCpu, currentCpu)
  previousCpu = currentCpu

  const totalBytes = os.totalmem()
  const usedBytes = Math.max(0, totalBytes - os.freemem())
  const hardware = await readWindowsHardware()
  const sensors = deriveLibreHardwareMetrics(hardware.sensors)

  return {
    sampledAt,
    cpu: {
      usagePercent: cpuUsagePercent,
      temperatureC: sensors.cpuTemperatureC,
    },
    gpu: {
      usagePercent: sensors.gpuLoadPercent ?? hardware.gpuEngineLoadPercent,
      temperatureC: sensors.gpuTemperatureC,
      vramUsedBytes: sensors.vramUsedBytes,
      vramTotalBytes: sensors.vramTotalBytes,
    },
    memory: {
      usedBytes,
      totalBytes,
      usagePercent: totalBytes > 0 ? usedBytes / totalBytes * 100 : null,
    },
  }
}
