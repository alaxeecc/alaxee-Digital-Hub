import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  analyzePresentMonCsv,
  parsePresentMonCsv,
  percentile,
  qpcTicksFromHrtime,
  qpcTicksToMilliseconds,
  renderPerformanceReportHtml,
  serializeRowsAsCsv,
} from '../scripts/performance/perf-core.mjs'

const qpcFrequencyHz = 10_000_000
const runnerScript = readFileSync(new URL('../scripts/performance/local-device-perf.mjs', import.meta.url), 'utf8')
const inventoryScript = readFileSync(new URL('../scripts/performance/windows-device-inventory.ps1', import.meta.url), 'utf8')

function buildV2Csv(options = {}) {
  const header = [
    'Application', 'ProcessID', 'SwapChainAddress', 'PresentRuntime', 'SyncInterval', 'PresentFlags',
    'VidPnSourceId', 'LayerIndex', 'AllowsTearing', 'PresentMode', 'CPUStartQPC', 'FrameTime',
    'CPUBusy', 'CPUWait', 'GPULatency', 'GPUTime', 'GPUBusy', 'GPUWait', 'DisplayLatency',
    'DisplayedTime', 'AnimationError', 'AnimationTime', 'MsFlipDelay',
  ]
  const start = BigInt(options.startQpcTicks ?? '1000000000')
  const intervalTicks = 166_670n
  const rows = Array.from({ length: options.frameCount ?? 12 }, (_, index) => [
    'msedge.exe', '4020', '0x00000001', 'DXGI', '1', '0', '0', '0', '0',
    'Hardware Composed: Independent Flip',
    String(start + BigInt(index) * intervalTicks),
    '16.667', '2.1', '0.4', '0.2', '1.4', '1.1', '0.3', '8.2', '16.667', 'NA', 'NA', '0',
  ])
  if (options.includeUnrelated !== false) {
    rows.push([
      'msedge.exe', '9999', '0x00000099', 'DXGI', '1', '0', '0', '0', '0',
      'Composed: Flip', String(start + 5n * intervalTicks), '16.667', '2', '0.4', '0.2',
      '1.4', '1.1', '0.3', '8.2', '16.667', 'NA', 'NA', '0',
    ])
  }
  return [header.join(','), ...rows.map((row) => row.join(','))].join('\r\n')
}

function buildLegacyCsv() {
  const header = [
    'Application', 'ProcessID', 'SwapChainAddress', 'PresentMode', 'CPUStartQPCTime',
    'MsBetweenDisplayChange', 'MsCPUBusy', 'MsGPUBusy', 'DisplayLatency', 'DisplayedTime', 'VidPnSourceId',
  ]
  const rows = Array.from({ length: 12 }, (_, index) => [
    'msedge.exe', '4020', '0x00000001', 'Composed: Flip',
    (index * 16.667).toFixed(3), '16.667', '2.1', '1.1', '8.2', '16.667', '0',
  ].join(','))
  return [header.join(','), ...rows].join('\n')
}

test('Windows inventory exposes the high-resolution QPC frequency used by Node and PresentMon', () => {
  assert.match(inventoryScript, /System\.Diagnostics\.Stopwatch\]::IsHighResolution/)
  assert.match(inventoryScript, /System\.Diagnostics\.Stopwatch\]::Frequency/)
  assert.match(runnerScript, /--qpc_time['"]/)
  assert.doesNotMatch(runnerScript, /--qpc_time_ms/)
})

test('Node hrtime nanoseconds convert back to QPC ticks without a trace-relative offset', () => {
  assert.equal(qpcTicksFromHrtime(1_000_000_000n, 10_000_000), 10_000_000n)
  assert.equal(qpcTicksToMilliseconds(166_670n, 10_000_000), 16.667)
  assert.throws(() => qpcTicksFromHrtime(-1n, 10_000_000), /non-negative/)
  assert.throws(() => qpcTicksFromHrtime(1n, 0), /positive/)
})

test('CSV parser handles BOM, quoted delimiters, escaped quotes and CRLF', () => {
  const parsed = parsePresentMonCsv('\uFEFFApplication,ProcessID,WindowTitle\r\nmsedge.exe,4020,"Home, main ""Aurora"""\r\n')
  assert.equal(parsed.headers.length, 3)
  assert.equal(parsed.rows[0].WindowTitle, 'Home, main "Aurora"')
  assert.deepEqual(parsed.errors, [])
})

test('PresentMon 2.6 v2 raw-QPC schema uses DisplayedTime when MsBetweenDisplayChange is absent', () => {
  const result = analyzePresentMonCsv(
    buildV2Csv(),
    [4020],
    '1000000000',
    '1002500000',
    { qpcFrequencyHz },
  )
  assert.equal(result.captureValid, true)
  assert.equal(result.schema, 'presentmon-v2-raw-qpc')
  assert.equal(result.timestampColumn, 'CPUStartQPC')
  assert.equal(result.displayIntervalSource, 'DisplayedTime')
  assert.equal(result.displayedFrames, 12)
  assert.equal(result.totalTargetRows, 12)
  assert.equal(result.rowsForEdgeProcessFamily, 12)
  assert.equal(result.processIds.length, 1)
  assert.equal(result.swapChainEvidence.displayedFramesWithCompleteEvidence, 12)
  assert.equal(result.displayIntervalMs.samples, 12)
  assert.ok(Math.abs(result.estimatedDisplayCadenceHz - 59.9994) < 0.01)
  assert.equal(result.frames[0].NormalizedQpcOffsetMs, 0)
  assert.equal(result.frames[0].NormalizedDisplayIntervalMs, 16.667)
})

test('legacy QPC-milliseconds schema uses an explicit ETW trace origin and MsBetweenDisplayChange', () => {
  const result = analyzePresentMonCsv(
    buildLegacyCsv(),
    [4020],
    '2000000000',
    '2002500000',
    { qpcFrequencyHz, sessionStartQpcTicks: '2000000000' },
  )
  assert.equal(result.captureValid, true)
  assert.equal(result.schema, 'presentmon-legacy-qpc-ms')
  assert.equal(result.timestampColumn, 'CPUStartQPCTime')
  assert.equal(result.displayIntervalSource, 'MsBetweenDisplayChange')
  assert.equal(result.displayedFrames, 12)
  assert.equal(result.displayIntervalMs.samples, 12)
})

test('ambiguous TimeInMs values are not assumed to share the QPC clock domain', () => {
  const csv = [
    'Application,ProcessID,SwapChainAddress,PresentMode,TimeInMs,DisplayedTime,VidPnSourceId',
    ...Array.from({ length: 12 }, (_, index) => [
      'msedge.exe', '4020', '0x00000001', 'Composed: Flip',
      String(index * 16.667), '16.667', '0',
    ].join(',')),
  ].join('\n')
  const result = analyzePresentMonCsv(csv, [4020], '2000000000', '2002500000', { qpcFrequencyHz })
  assert.equal(result.captureValid, false)
  assert.equal(result.timestampEncoding, 'unknown')
  assert.ok(result.reasons.some((reason) => reason.includes('QPC timestamp')))
})

test('trace-relative legacy timestamps are rejected without their exact QPC origin', () => {
  const result = analyzePresentMonCsv(buildLegacyCsv(), [4020], '2000000000', '2002500000', { qpcFrequencyHz })
  assert.equal(result.captureValid, false)
  assert.equal(result.totalTargetRows, 0)
  assert.ok(result.reasons.some((reason) => reason.includes('exact trace-start QPC origin')))
})

test('scenario boundaries are start-inclusive and end-exclusive', () => {
  const start = 3_000_000_000n
  const csv = buildV2Csv({ startQpcTicks: start.toString(), frameCount: 12, includeUnrelated: false })
  const withBoundary = csv + '\r\n' + [
    'msedge.exe', '4020', '0x00000001', 'DXGI', '1', '0', '0', '0', '0',
    'Hardware Composed: Independent Flip',
    String(start + 2_000_000n),
    '16.667', '2.1', '0.4', '0.2', '1.4', '1.1', '0.3', '8.2', '16.667', 'NA', 'NA', '0',
  ].join(',')
  const result = analyzePresentMonCsv(withBoundary, [4020], start.toString(), (start + 2_000_000n).toString(), { qpcFrequencyHz })
  assert.equal(result.captureValid, true)
  assert.equal(result.totalTargetRows, 12)
  assert.ok(result.frames.every((row) => Number(row.NormalizedQpcOffsetMs) < 200))
})

test('wrong Edge processes and windows produce invalid captures rather than empty healthy results', () => {
  const result = analyzePresentMonCsv(buildV2Csv(), [1234], '1000000000', '1002500000', { qpcFrequencyHz })
  assert.equal(result.captureValid, false)
  assert.equal(result.displayedFrames, 0)
  assert.ok(result.reasons.some((reason) => reason.includes('No PresentMon rows matched')))
})

test('missing display evidence and NA values never become a fabricated cadence', () => {
  const csv = [
    'Application,ProcessID,SwapChainAddress,PresentMode,CPUStartQPC,DisplayedTime,VidPnSourceId',
    ...Array.from({ length: 12 }, (_, index) => [
      'msedge.exe', '4020', '0x00000001', 'Composed: Flip',
      String(4_000_000_000n + BigInt(index) * 166_670n), 'NA', '0',
    ].join(',')),
  ].join('\n')
  const result = analyzePresentMonCsv(csv, [4020], '4000000000', '4002500000', { qpcFrequencyHz })
  assert.equal(result.captureValid, false)
  assert.equal(result.estimatedDisplayCadenceHz, null)
  assert.ok(result.reasons.some((reason) => reason.includes('displayed frames')))
  assert.ok(result.reasons.some((reason) => reason.includes('display interval')))
})

test('malformed quotes and row-width mismatches invalidate the capture', () => {
  const malformed = parsePresentMonCsv('Application,ProcessID\n"msedge.exe,4020\n')
  assert.ok(malformed.errors.some((error) => error.includes('Unterminated quoted field')))
  const mismatch = analyzePresentMonCsv(
    'Application,ProcessID,CPUStartQPC\nmsedge.exe,4020,5000000000,unexpected',
    [4020],
    '5000000000',
    '5001000000',
    { qpcFrequencyHz },
  )
  assert.equal(mismatch.captureValid, false)
  assert.ok(mismatch.reasons.some((reason) => reason.includes('CSV is malformed')))
})

test('fewer than ten complete display-attribution rows are invalid', () => {
  const result = analyzePresentMonCsv(
    buildV2Csv({ frameCount: 9, includeUnrelated: false }),
    [4020],
    '1000000000',
    '1002500000',
    { qpcFrequencyHz },
  )
  assert.equal(result.captureValid, false)
  assert.ok(result.reasons.some((reason) => reason.includes('at least 10')))
})

test('percentiles are deterministic and invalid HTML never implies a valid capture', () => {
  assert.equal(percentile([1, 2, 3, 4, 5], 0.5), 3)
  const html = renderPerformanceReportHtml({
    generatedAt: '2026-11-08T00:00:00.000Z',
    presentMonVersion: '2.6.0',
    scenarios: [{
      name: 'test',
      description: 'capture test',
      presentMon: {
        captureValid: false,
        displayIntervalSource: 'DisplayedTime',
        reasons: ['no displayed frames'],
        displayedFrames: 0,
        totalTargetRows: 0,
      },
      browser: {},
    }],
    warnings: [],
    device: { gpus: [], displays: [] },
  })
  assert.match(html, /实际显示帧采集未通过有效性检查/)
  assert.match(html, /no displayed frames/)
  assert.match(html, /Unavailable/)
  assert.match(html, /DisplayedTime/)
})

test('normalized filtered frame CSV round-trips canonical metric columns', () => {
  const result = analyzePresentMonCsv(buildV2Csv(), [4020], '1000000000', '1002500000', { qpcFrequencyHz })
  const csv = serializeRowsAsCsv(result.frames)
  const parsed = parsePresentMonCsv(csv)
  assert.equal(parsed.rows.length, 12)
  assert.equal(parsed.rows[0].NormalizedDisplayIntervalMs, '16.667')
  assert.equal(parsed.rows[0].NormalizedQpcOffsetMs, '0')
})
