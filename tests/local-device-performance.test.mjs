import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  analyzePresentMonCsv,
  parsePresentMonCsv,
  percentile,
  renderPerformanceReportHtml,
  serializeRowsAsCsv,
} from '../scripts/performance/perf-core.mjs'


const windowsInventoryScript = readFileSync(
  new URL('../scripts/performance/windows-device-inventory.ps1', import.meta.url),
  'utf8',
)

test('Windows display inventory references both Forms and Drawing assemblies', () => {
  assert.match(
    windowsInventoryScript,
    /-ReferencedAssemblies\s+@\(\s*'System\.Windows\.Forms\.dll'\s*,\s*'System\.Drawing\.dll'\s*\)/,
  )
})

const sampleCsv = [
  'Application,ProcessID,CPUStartQPCTime,DisplayedTime,MsBetweenDisplayChange,MsCPUBusy,MsGPUBusy,DisplayLatency,PresentMode,SwapChainAddress,VidPnSourceId',
  ...Array.from({ length: 12 }, (_, index) => [
    'msedge.exe', '4020', String(100 + index), '16.667', '16.667', '2.1', '1.4', '8.2', 'Composed: Flip', '0x00000001', '0',
  ].join(',')),
  'msedge.exe,9999,106,16.667,16.667,2,1,8,Composed: Flip,0x00000002,0',
].join('\r\n')

test('PresentMon CSV parser handles headers, rows and quoted cells', () => {
  const parsed = parsePresentMonCsv('Application,ProcessID,PresentMode\r\nmsedge.exe,4020,"Composed: Flip"\r\n')
  assert.equal(parsed.headers.length, 3)
  assert.equal(parsed.rows[0].PresentMode, 'Composed: Flip')
})

test('PresentMon analysis only accepts matching Edge processes and scenario QPC windows', () => {
  const result = analyzePresentMonCsv(sampleCsv, [4020], 100, 111)
  assert.equal(result.captureValid, true)
  assert.equal(result.displayedFrames, 12)
  assert.equal(result.processIds.length, 1)
  assert.ok(Math.abs(result.estimatedDisplayCadenceHz - 59.9994) < 0.01)
})

test('missing display evidence is invalid and never becomes a fabricated frame rate', () => {
  const invalidCsv = [
    'Application,ProcessID,CPUStartQPCTime,DisplayedTime,MsBetweenDisplayChange',
    ...Array.from({ length: 12 }, (_, index) => 'msedge.exe,4020,' + (100 + index) + ',NA,NA'),
  ].join('\n')
  const result = analyzePresentMonCsv(invalidCsv, [4020], 100, 111)
  assert.equal(result.captureValid, false)
  assert.equal(result.estimatedDisplayCadenceHz, null)
  assert.ok(result.reasons.length > 0)
})

test('wrong process IDs or a non-overlapping timing window are invalid', () => {
  const result = analyzePresentMonCsv(sampleCsv, [1111], 500, 800)
  assert.equal(result.captureValid, false)
  assert.equal(result.displayedFrames, 0)
})

test('percentiles are deterministic and HTML clearly labels an invalid capture', () => {
  assert.equal(percentile([1, 2, 3, 4, 5], 0.5), 3)
  const html = renderPerformanceReportHtml({
    generatedAt: '2026-11-08T00:00:00.000Z',
    presentMonVersion: '2.6.0',
    scenarios: [{ name: 'test', description: 'capture test', presentMon: { captureValid: false, reasons: ['no DisplayedTime'], displayedFrames: 0, totalTargetRows: 0 }, browser: {} }],
    warnings: [],
    device: { gpus: [], displays: [] },
  })
  assert.match(html, /实际显示帧采集未通过有效性检查/)
  assert.match(html, /no DisplayedTime/)
  assert.match(html, /Unavailable/)
})

test('filtered frame CSV preserves values when serialized and parsed again', () => {
  const csv = serializeRowsAsCsv([{ Application: 'msedge.exe', PresentMode: 'Composed: Flip' }])
  const parsed = parsePresentMonCsv(csv)
  assert.equal(parsed.rows[0].Application, 'msedge.exe')
  assert.equal(parsed.rows[0].PresentMode, 'Composed: Flip')
})
