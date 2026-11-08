const number = (value) => {
  if (value === undefined || value === null) return null
  const text = String(value).trim()
  if (!text || text.toUpperCase() === 'NA' || text.toUpperCase() === 'N/A') return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : null
}

const present = (value) => {
  if (value === undefined || value === null) return false
  const text = String(value).trim()
  return text.length > 0 && text.toUpperCase() !== 'NA' && text.toUpperCase() !== 'N/A'
}

function parseIntegerBigInt(value) {
  if (typeof value === 'bigint') return value
  if (value === undefined || value === null) return null
  const text = String(value).trim()
  if (!/^-?\d+$/u.test(text)) return null
  try { return BigInt(text) } catch { return null }
}

export function qpcTicksFromHrtime(hrtimeNanoseconds, frequencyHz) {
  const nanoseconds = parseIntegerBigInt(hrtimeNanoseconds)
  const frequency = parseIntegerBigInt(frequencyHz)
  if (nanoseconds === null || nanoseconds < 0n) throw new TypeError('hrtimeNanoseconds must be a non-negative integer')
  if (frequency === null || frequency <= 0n) throw new TypeError('frequencyHz must be a positive integer')
  return ((nanoseconds * frequency) + 500_000_000n) / 1_000_000_000n
}

export function qpcTicksToMilliseconds(ticks, frequencyHz) {
  const delta = parseIntegerBigInt(ticks)
  const frequency = number(frequencyHz)
  if (delta === null || !Number.isFinite(frequency) || frequency <= 0) return null
  return Number(delta) * 1000 / frequency
}

function parseCsvRecordsDetailed(input) {
  const text = String(input ?? '').replace(/^\uFEFF/u, '')
  const records = []
  const errors = []
  let record = []
  let field = ''
  let quoted = false
  let afterQuote = false
  let line = 1
  let recordLine = 1

  const finishRecord = () => {
    record.push(field)
    if (record.some((value) => value.length > 0)) records.push({ values: record, line: recordLine })
    record = []
    field = ''
    afterQuote = false
    recordLine = line
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
        afterQuote = true
      } else {
        field += char
        if (char === '\n') line += 1
        else if (char === '\r' && text[index + 1] !== '\n') line += 1
      }
      continue
    }

    if (afterQuote) {
      if (char === ',') {
        record.push(field)
        field = ''
        afterQuote = false
      } else if (char === '\r' || char === '\n') {
        if (char === '\r' && text[index + 1] === '\n') index += 1
        line += 1
        finishRecord()
      } else if (char.trim() === '') {
        // Whitespace between a closing quote and the delimiter is harmless.
      } else {
        errors.push('Unexpected character after a closing quote near line ' + line)
        field += char
        afterQuote = false
      }
      continue
    }

    if (char === '"' && field.length === 0) {
      quoted = true
    } else if (char === ',') {
      record.push(field)
      field = ''
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      line += 1
      finishRecord()
    } else {
      field += char
    }
  }

  if (quoted) {
    errors.push('Unterminated quoted field beginning near line ' + recordLine)
  } else if (field.length > 0 || record.length > 0 || afterQuote) {
    finishRecord()
  }
  return { records, errors }
}

export function parseCsvRecords(input) {
  return parseCsvRecordsDetailed(input).records.map((record) => record.values)
}

export function parsePresentMonCsv(input) {
  const parsed = parseCsvRecordsDetailed(input)
  if (parsed.records.length === 0) {
    return { headers: [], rows: [], errors: parsed.errors, malformedRows: 0 }
  }

  const headers = parsed.records[0].values.map((value) => String(value).trim())
  const errors = [...parsed.errors]
  const malformedHeaders = headers.filter((header) => !header)
  const duplicateHeaders = headers.filter((header, index) => headers.indexOf(header) !== index)
  if (malformedHeaders.length) errors.push('CSV contains an empty column header')
  if (duplicateHeaders.length) errors.push('CSV contains duplicate column headers: ' + [...new Set(duplicateHeaders)].join(', '))

  let malformedRows = 0
  const rows = []
  for (const record of parsed.records.slice(1)) {
    if (record.values.length !== headers.length) {
      malformedRows += 1
      errors.push('CSV row near line ' + record.line + ' has ' + record.values.length + ' fields; expected ' + headers.length)
      continue
    }
    rows.push(Object.fromEntries(headers.map((header, index) => [header, record.values[index]])))
  }

  return { headers, rows, errors, malformedRows }
}

export function percentile(values, fraction) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (sorted.length === 0) return null
  if (sorted.length === 1) return sorted[0]
  const ratio = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0
  const position = ratio * (sorted.length - 1)
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return sorted[lower] + ((sorted[upper] - sorted[lower]) * (position - lower))
}

export function summarizeValues(values) {
  const clean = values.filter(Number.isFinite)
  if (clean.length === 0) return { samples: 0, p50: null, p95: null, p99: null, min: null, max: null }
  return {
    samples: clean.length,
    p50: percentile(clean, 0.5),
    p95: percentile(clean, 0.95),
    p99: percentile(clean, 0.99),
    min: Math.min(...clean),
    max: Math.max(...clean),
  }
}

function firstHeader(headers, candidates) {
  return candidates.find((candidate) => headers.includes(candidate)) ?? null
}

function qpcTimeSchema(headers) {
  const rawQpcColumn = firstHeader(headers, ['CPUStartQPC', 'TimeInQPC'])
  if (rawQpcColumn) {
    return { column: rawQpcColumn, encoding: 'raw-qpc-ticks', name: 'presentmon-v2-raw-qpc' }
  }
  const relativeMsColumn = firstHeader(headers, [
    'CPUStartQPCTime',
    'CPUStartQPCTimeInMs',
    'TimeInMs',
  ])
  if (relativeMsColumn) {
    return { column: relativeMsColumn, encoding: 'trace-relative-ms', name: 'presentmon-legacy-qpc-ms' }
  }
  return { column: null, encoding: 'unknown', name: 'unknown' }
}

function qpcForRow(row, schema, qpcFrequencyHz, sessionStartQpcTicks) {
  const raw = row[schema.column]
  if (!present(raw)) return null
  if (schema.encoding === 'raw-qpc-ticks') return parseIntegerBigInt(raw)
  if (schema.encoding === 'trace-relative-ms') {
    const origin = parseIntegerBigInt(sessionStartQpcTicks)
    const elapsedMs = number(raw)
    if (origin === null || elapsedMs === null || !Number.isFinite(qpcFrequencyHz) || qpcFrequencyHz <= 0) return null
    return origin + BigInt(Math.round(elapsedMs * qpcFrequencyHz / 1000))
  }
  return null
}

function firstNumber(row, columns) {
  for (const column of columns) {
    const value = number(row[column])
    if (value !== null) return value
  }
  return null
}

export function analyzePresentMonCsv(
  csvText,
  targetProcessIds,
  startQpcTicks,
  endQpcTicks,
  options = {},
) {
  const parsed = parsePresentMonCsv(csvText)
  const headers = parsed.headers
  const rows = parsed.rows
  const timestamp = qpcTimeSchema(headers)
  const qpcFrequencyHz = number(options.qpcFrequencyHz)
  const sessionStartQpcTicks = options.sessionStartQpcTicks
  const start = parseIntegerBigInt(startQpcTicks)
  const end = parseIntegerBigInt(endQpcTicks)
  const processIds = new Set((targetProcessIds ?? []).map(Number).filter((value) => Number.isInteger(value) && value > 0))

  const displayedTimeColumn = firstHeader(headers, ['DisplayedTime', 'MsDisplayedTime'])
  const legacyIntervalColumn = headers.includes('MsBetweenDisplayChange') ? 'MsBetweenDisplayChange' : null
  const intervalFallbackColumn = displayedTimeColumn
  const cpuBusyColumn = firstHeader(headers, ['MsCPUBusy', 'CPUBusy'])
  const gpuBusyColumn = firstHeader(headers, ['MsGPUBusy', 'GPUBusy'])
  const displayLatencyColumn = firstHeader(headers, ['DisplayLatency', 'MsDisplayLatency'])
  const missingHeaders = []
  for (const column of ['ProcessID', 'SwapChainAddress', 'PresentMode', 'VidPnSourceId']) {
    if (!headers.includes(column)) missingHeaders.push(column)
  }
  if (!timestamp.column) missingHeaders.push('QPC timestamp (CPUStartQPC or TimeInQPC)')
  if (!displayedTimeColumn && !legacyIntervalColumn) missingHeaders.push('DisplayedTime or MsBetweenDisplayChange')

  const reasons = []
  if (headers.length === 0) reasons.push('PresentMon CSV is empty or has no readable header row')
  if (parsed.errors.length) reasons.push('PresentMon CSV is malformed: ' + parsed.errors.slice(0, 3).join('; '))
  if (missingHeaders.length) reasons.push('PresentMon CSV lacks required fields: ' + missingHeaders.join(', '))
  if (processIds.size === 0) reasons.push('No Edge process family IDs were identified for the isolated browser profile')
  if (timestamp.encoding === 'trace-relative-ms' && parseIntegerBigInt(sessionStartQpcTicks) === null) {
    reasons.push('PresentMon timestamps are relative to the ETW trace start; an exact trace-start QPC origin was not supplied')
  }
  if (!Number.isSafeInteger(qpcFrequencyHz) || qpcFrequencyHz <= 0) {
    reasons.push('Windows QueryPerformanceCounter frequency is missing or invalid')
  }
  if (start === null || end === null || end <= start) {
    reasons.push('Scenario QPC bounds are missing or invalid')
  }

  const rowsForProcess = rows.filter((row) => processIds.has(number(row.ProcessID)))
  const targetRows = []
  let rowsWithoutComparableTime = 0
  if (start !== null && end !== null && end > start) {
    for (const row of rowsForProcess) {
      const rowQpc = qpcForRow(row, timestamp, qpcFrequencyHz, sessionStartQpcTicks)
      if (rowQpc === null) {
        rowsWithoutComparableTime += 1
        continue
      }
      // Start is inclusive and end is exclusive, so adjacent scenarios cannot double-count a frame.
      if (rowQpc >= start && rowQpc < end) {
        const offsetMs = Number(rowQpc - start) * 1000 / qpcFrequencyHz
        const displayedTimeMs = firstNumber(row, ['DisplayedTime', 'MsDisplayedTime'])
        const intervalFromLegacy = number(row.MsBetweenDisplayChange)
        const cpuBusyMs = firstNumber(row, ['MsCPUBusy', 'CPUBusy'])
        const gpuBusyMs = firstNumber(row, ['MsGPUBusy', 'GPUBusy'])
        const displayLatencyMs = firstNumber(row, ['DisplayLatency', 'MsDisplayLatency'])
        targetRows.push({
          ...row,
          NormalizedQpcOffsetMs: Number.isFinite(offsetMs) ? offsetMs : null,
          NormalizedDisplayedTimeMs: displayedTimeMs,
          NormalizedDisplayIntervalMs: intervalFromLegacy !== null && intervalFromLegacy > 0
            ? intervalFromLegacy
            : displayedTimeMs,
          NormalizedCPUBusyMs: cpuBusyMs,
          NormalizedGPUBusyMs: gpuBusyMs,
          NormalizedDisplayLatencyMs: displayLatencyMs,
        })
      }
    }
  }
  if (rowsForProcess.length > 0 && rowsWithoutComparableTime === rowsForProcess.length && timestamp.encoding === 'trace-relative-ms' && parseIntegerBigInt(sessionStartQpcTicks) === null) {
    // The reason above is sufficient; keep this count visible for diagnosis without inferring a window.
  }
  if (rowsForProcess.length === 0) reasons.push('No PresentMon rows matched the isolated Edge process family')
  if (rowsForProcess.length > 0 && targetRows.length === 0) {
    reasons.push('No PresentMon rows matched the Edge process family and scenario QPC time window')
  }

  const displayedRows = targetRows.filter((row) => {
    const displayedTime = number(row.NormalizedDisplayedTimeMs)
    if (displayedTime !== null) return displayedTime > 0
    return number(row.NormalizedDisplayIntervalMs) > 0
  })
  const intervalSource = targetRows.some((row) => {
    const value = number(row.MsBetweenDisplayChange)
    return value !== null && value > 0
  }) ? 'MsBetweenDisplayChange' : intervalFallbackColumn
  const intervalValues = displayedRows
    .map((row) => number(row.NormalizedDisplayIntervalMs))
    .filter((value) => value !== null && value > 0)
  const completeEvidenceRows = displayedRows.filter((row) => (
    present(row.SwapChainAddress)
    && present(row.PresentMode)
    && present(row.VidPnSourceId)
  ))
  const displaySourceIds = [...new Set(completeEvidenceRows.map((row) => String(row.VidPnSourceId).trim()))]
  const swapChainAddresses = [...new Set(completeEvidenceRows.map((row) => String(row.SwapChainAddress).trim()))]
  const presentModes = [...new Set(completeEvidenceRows.map((row) => String(row.PresentMode).trim()))]

  if (displayedRows.length < 10) reasons.push('Only ' + displayedRows.length + ' displayed frames were captured; at least 10 are required to validate capture')
  if (intervalValues.length < 10) reasons.push('PresentMon did not provide at least 10 valid display interval samples')
  if (completeEvidenceRows.length < 10) {
    reasons.push('Fewer than 10 displayed Edge frames carried SwapChainAddress, PresentMode and VidPnSourceId together')
  }
  if (displaySourceIds.length === 0) reasons.push('PresentMon did not provide a VidPnSourceId for the Edge display frames')

  const intervalSummary = summarizeValues(intervalValues)
  const displayedTimeValues = displayedRows
    .map((row) => number(row.NormalizedDisplayedTimeMs))
    .filter((value) => value !== null && value > 0)
  const cpuBusy = displayedRows.map((row) => number(row.NormalizedCPUBusyMs)).filter((value) => value !== null)
  const gpuBusy = displayedRows.map((row) => number(row.NormalizedGPUBusyMs)).filter((value) => value !== null)
  const displayLatency = displayedRows.map((row) => number(row.NormalizedDisplayLatencyMs)).filter((value) => value !== null)

  return {
    captureValid: reasons.length === 0,
    reasons,
    schema: timestamp.name,
    timestampColumn: timestamp.column,
    timestampEncoding: timestamp.encoding,
    displayIntervalSource: intervalSource,
    qpcFrequencyHz,
    totalTargetRows: targetRows.length,
    displayedFrames: displayedRows.length,
    notDisplayedFrames: targetRows.length - displayedRows.length,
    rowsForEdgeProcessFamily: rowsForProcess.length,
    rowsWithoutComparableTime,
    swapChainEvidence: {
      displayedFramesWithCompleteEvidence: completeEvidenceRows.length,
      swapChainAddresses,
      presentModes,
      displaySourceIds,
    },
    processIds: [...new Set(targetRows.map((row) => number(row.ProcessID)).filter((value) => value !== null))],
    displayIntervalMs: intervalSummary,
    displayedTimeMs: summarizeValues(displayedTimeValues),
    cpuBusyMs: summarizeValues(cpuBusy),
    gpuBusyMs: summarizeValues(gpuBusy),
    displayLatencyMs: summarizeValues(displayLatency),
    estimatedDisplayCadenceHz: intervalSummary.p50 && intervalSummary.p50 > 0 ? 1000 / intervalSummary.p50 : null,
    frames: targetRows,
    missingHeaders,
    csvErrors: parsed.errors,
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char])
}

function formatNumber(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : 'Unavailable'
}

export function renderPerformanceReportHtml(report) {
  const scenarioRows = (report.scenarios ?? []).map((scenario) => {
    const present = scenario.presentMon
    const browser = scenario.browser
    const valid = Boolean(present?.captureValid)
    const intervalSource = present?.displayIntervalSource ? 'Source: ' + present.displayIntervalSource : ''
    return '<tr><td><strong>' + escapeHtml(scenario.name) + '</strong><small>' + escapeHtml(scenario.description) + '</small></td>'
      + '<td><span class="badge ' + (valid ? 'valid' : 'invalid') + '">' + (valid ? 'Valid frame capture' : 'Capture invalid') + '</span><small>'
      + (present?.displayedFrames ?? 0) + ' displayed frames / ' + (present?.totalTargetRows ?? 0) + ' matched rows</small></td>'
      + '<td>' + formatNumber(present?.estimatedDisplayCadenceHz, 1) + '<small>estimated display cadence (Hz)</small><small>' + escapeHtml(intervalSource) + '</small></td>'
      + '<td>' + formatNumber(present?.displayIntervalMs?.p95) + ' ms<small>display interval p95</small></td>'
      + '<td>' + (browser?.longAnimationFrames?.count ?? 0) + '<small>LoAF entries</small></td>'
      + '<td>' + formatNumber(browser?.longAnimationFrames?.blockingDurationMs) + ' ms<small>LoAF blocking time</small></td></tr>'
  }).join('')
  const warnings = (report.warnings ?? []).map((warning) => '<li>' + escapeHtml(warning) + '</li>').join('')
  const device = report.device ?? {}
  const gpus = (device.gpus ?? []).map((gpu) => '<li>' + escapeHtml(gpu.name) + ' <small>Driver ' + escapeHtml(gpu.driverVersion ?? 'unknown') + '</small></li>').join('')
  const displays = (device.displays ?? []).map((display) => '<li>' + escapeHtml(display.deviceName) + ' · ' + display.width + '×' + display.height + ' · ' + (display.refreshRateHz || 'unknown') + ' Hz' + (display.isRecommended ? ' · selected' : '') + '</li>').join('')
  const invalid = (report.scenarios ?? []).filter((scenario) => !scenario.presentMon?.captureValid).map((scenario) => {
    return '<section><h3>' + escapeHtml(scenario.name) + '</h3><ul>'
      + (scenario.presentMon?.reasons ?? []).map((reason) => '<li>' + escapeHtml(reason) + '</li>').join('') + '</ul></section>'
  }).join('')
  const allValid = report.scenarios?.length > 0 && report.scenarios.every((scenario) => scenario.presentMon?.captureValid)
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>ALAXEE Start · 设备性能基线</title><style>'
    + ':root{color-scheme:dark;font-family:Inter,"Segoe UI",system-ui,sans-serif;background:#0b1020;color:#e9edff}'
    + 'body{margin:0;padding:32px;max-width:1180px;margin-inline:auto;background:radial-gradient(ellipse at 18% 0%,#26335b 0,transparent 42%),#0b1020}'
    + 'h1{font-size:28px;margin:0 0 8px}h2{font-size:18px;margin:28px 0 12px}p,small{color:#aab4d1}small{display:block;font-size:11px;margin-top:4px}'
    + '.status{padding:12px 16px;border:1px solid #405076;border-radius:14px;margin:20px 0;background:#18243d}.status.valid{border-color:#287d67}.status.invalid{border-color:#a95d70}'
    + '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:18px 0}.card,table,.panel{background:#151e34;border:1px solid #2b3858;border-radius:14px}.card{padding:15px}.card strong{font-size:24px;display:block;margin-top:8px}'
    + 'table{width:100%;border-collapse:collapse;overflow:hidden}th,td{text-align:left;padding:13px;border-bottom:1px solid #2a3550;font-size:12px}th{color:#b7c3e4}'
    + '.badge{display:inline-block;padding:4px 8px;border-radius:20px;font-size:11px}.badge.valid{background:#173e35;color:#9ae3c9}.badge.invalid{background:#482334;color:#ffc2d0}'
    + '.panel{padding:16px;margin:14px 0}ul{padding-left:20px;color:#b7c3e4}li{margin:7px 0}.muted{font-size:12px;color:#91a0c4}'
    + '@media(max-width:700px){body{padding:18px}table{display:block;overflow:auto;white-space:nowrap}}</style></head><body>'
    + '<h1>ALAXEE Start · 本机性能基线</h1><p>生成时间：' + escapeHtml(report.generatedAt) + ' · Edge ' + escapeHtml(report.browserVersion ?? 'unknown') + ' · PresentMon ' + escapeHtml(report.presentMonVersion) + '</p>'
    + '<div class="status ' + (allValid ? 'valid' : 'invalid') + '"><strong>' + (allValid ? '实际显示帧采集有效' : '实际显示帧采集未通过有效性检查') + '</strong><p>'
    + (allValid ? '以下数据来自 PresentMon 对独立 Edge 进程族采集的显示帧记录。' : '本报告不会把缺失或无效的帧数据换算成 FPS；先查看无效原因并修复采集链路。') + '</p></div>'
    + '<div class="grid"><div class="card">操作系统<strong>' + escapeHtml(device.os?.caption ?? 'unknown') + '</strong><small>Build ' + escapeHtml(device.os?.buildNumber ?? 'unknown') + '</small></div>'
    + '<div class="card">目标显示器<strong>' + (device.recommendedDisplay?.refreshRateHz || 'unknown') + ' Hz</strong><small>' + escapeHtml(device.recommendedDisplay?.deviceName ?? 'not detected') + '</small></div>'
    + '<div class="card">GPU 适配器<strong>' + (device.gpus?.length ?? 0) + '</strong><small>' + escapeHtml(device.gpus?.map((gpu) => gpu.name).join(' / ') ?? 'unknown') + '</small></div>'
    + '<div class="card">浏览器<strong>' + escapeHtml(report.browserVersion ?? 'unknown') + '</strong><small>Microsoft Edge · headed · hardware acceleration not disabled</small></div></div>'
    + '<h2>场景结果</h2><table><thead><tr><th>测试场景</th><th>采集状态</th><th>显示节奏</th><th>帧间隔</th><th>LoAF</th><th>LoAF 阻塞</th></tr></thead><tbody>' + scenarioRows + '</tbody></table>'
    + '<div class="panel"><h2>设备信息</h2><h3>GPU</h3><ul>' + (gpus || '<li>未读取到 GPU 信息</li>') + '</ul><h3>显示器</h3><ul>' + (displays || '<li>未读取到显示器信息</li>') + '</ul></div>'
    + '<div class="panel"><h2>采集异常与注意事项</h2><ul>' + (warnings || '<li>无额外警告</li>') + '</ul>' + invalid + '</div>'
    + '<div class="panel"><h2>使用说明</h2><p>这是同一设备的首次基线，不设置绝对通过阈值。显示节奏由 PresentMon 的显示间隔样本估算；它不等同于显示器标称刷新率，也不单独代表用户感知流畅度。</p>'
    + '<p>浏览器 LoAF / Long Task 和 CDP 数据用于定位主线程、样式、布局和脚本成本；PresentMon 用于观察 Windows 实际呈现/显示链路。两类指标不可互相替代。</p>'
    + '<p class="muted">原始 CSV 与 JSON 同目录保存。若 PresentMon 没有归属到本次独立 Edge 进程族的有效 DisplayedTime 数据，本报告会明确标记无效。</p></div></body></html>'
}

export function serializeRowsAsCsv(rows) {
  if (!rows.length) return ''
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const cell = (value) => {
    const text = String(value ?? '')
    return /[",\r\n]/u.test(text) ? '"' + text.replace(/"/gu, '""') + '"' : text
  }
  return [headers.join(','), ...rows.map((row) => headers.map((header) => cell(row[header])).join(','))].join('\r\n')
}
