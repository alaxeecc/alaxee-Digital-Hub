import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateCpuUsage, deriveLibreHardwareMetrics } from '../apps/vertical-monitor/system-metrics.mjs'

test('calculates CPU busy percentage from cumulative operating-system counters', () => {
  assert.equal(calculateCpuUsage(
    { total: 1000, idle: 700, coreCount: 4 },
    { total: 2000, idle: 1300, coreCount: 4 },
  ), 40)
})

test('rejects CPU counter resets and topology changes', () => {
  assert.equal(calculateCpuUsage(
    { total: 1000, idle: 700, coreCount: 4 },
    { total: 900, idle: 650, coreCount: 4 },
  ), null)
  assert.equal(calculateCpuUsage(
    { total: 1000, idle: 700, coreCount: 4 },
    { total: 2000, idle: 1300, coreCount: 6 },
  ), null)
})

test('maps CPU/GPU sensors without exposing hardware identities', () => {
  const metrics = deriveLibreHardwareMetrics([
    { parent: '/amdcpu/0', identifier: '/amdcpu/0/temperature/0', name: 'CPU Package', sensorType: 'Temperature', value: 61 },
    { parent: '/gpu-amd/0', identifier: '/gpu-amd/0/temperature/0', name: 'GPU Core', sensorType: 'Temperature', value: 49 },
    { parent: '/gpu-amd/0', identifier: '/gpu-amd/0/load/0', name: 'GPU Core', sensorType: 'Load', value: 34 },
    { parent: '/gpu-amd/0', identifier: '/gpu-amd/0/smalldata/3', name: 'D3D Dedicated Memory Used', sensorType: 'SmallData', value: 2048 },
  ])
  assert.deepEqual(metrics, {
    cpuTemperatureC: 61,
    gpuTemperatureC: 49,
    gpuLoadPercent: 34,
    vramUsedBytes: 2048 * 1024 * 1024,
    vramTotalBytes: null,
  })
  assert.equal(JSON.stringify(metrics).includes('gpu-amd'), false)
})

test('does not mistake GPU memory load percentage for memory size', () => {
  const metrics = deriveLibreHardwareMetrics([
    { parent: '/gpu-amd/0', identifier: '/gpu-amd/0/load/3', name: 'GPU Memory', sensorType: 'Load', value: 55 },
  ])
  assert.equal(metrics.gpuLoadPercent, 55)
  assert.equal(metrics.vramUsedBytes, null)
  assert.equal(metrics.vramTotalBytes, null)
})

test('returns unavailable hardware metrics when no supported sensors exist', () => {
  assert.deepEqual(deriveLibreHardwareMetrics([]), {
    cpuTemperatureC: null,
    gpuTemperatureC: null,
    gpuLoadPercent: null,
    vramUsedBytes: null,
    vramTotalBytes: null,
  })
})
