const number = (value) => {
  if (value === undefined || value === null || value === '' || String(value).trim().toUpperCase() === 'NA') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function parseCsvRecords(input) {
  const text = String(input ?? '').replace(/^\uFEFF/, '')
  const records = []
  let record = []
  let field = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1 }
      else if (char === '"') quoted = false
      else field += char
    } else if (char === '"' && field.length === 0) quoted = true
    else if (char === ',') { record.push(field); field = '' }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      record.push(field)
      if (record.some((value) => value.length > 0)) records.push(record)
      record = []
      field = ''
    } else field += char
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field)
    if (record.some((value) => value.length > 0)) records.push(record)
  }
  return records
}

export function parsePresentMonCsv(input) {
  const records = parseCsvRecords(input)
  if (records.length < 2) return { headers: [], rows: [] }
  const headers = records[0].map((value) => value.trim())
  const rows = records.slice(1).map((values) => Object.fromEntries(
    headers.map((header, index) => [header, values[index] ?? '']),
  ))
  return { headers, rows }
}

export function percentile(values, fraction) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (sorted.length === 0) return null
  if (sorted.length === 1) return sorted[0]
  const position = Math.min(1, Math.max(0, fraction)) * (sorted.length - 1)
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return sorted[lower] + ((sorted[upper] - sorted[lower]) * (position - lower))
}

export function summarizeValues(values) {
  const clean = values.filter(Number.isFinite)
  if (clean.length === 0) return { samples: 0, p50: null, p95: null, min: null, max: null }
  return {
    samples: clean.length,
    p50: percentile(clean, 0.5),
    p95: percentile(clean, 0.95),
    min: Math.min(...clean),
    max: Math.max(...clean),
  }
}

export function analyzePresentMonCsv(csvText, targetProcessIds, startQpcMs, endQpcMs) {
  const parsed = parsePresentMonCsv(csvText)
  const headers = parsed.headers
  const rows = parsed.rows
  const requiredHeaders = ['ProcessID', 'CPUStartQPCTime', 'DisplayedTime', 'MsBetweenDisplayChange', 'SwapChainAddress', 'PresentMode', 'VidPnSourceId']
  const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header))
  const processIds = new Set((targetProcessIds ?? []).map(Number))
  const targetRows = rows.filter((row) => {
    const processId = number(row.ProcessID)
    const qpcTime = number(row.CPUStartQPCTime)
    return processIds.has(processId) && qpcTime !== null && qpcTime >= startQpcMs && qpcTime <= endQpcMs
  })
  const displayedRows = targetRows.filter((row) => {
    const displayedTime = number(row.DisplayedTime)
    return displayedTime !== null && displayedTime > 0
  })
  const swapChainRows = displayedRows.filter((row) => String(row.SwapChainAddress ?? '').trim() && String(row.SwapChainAddress).trim().toUpperCase() !== 'NA' && String(row.PresentMode ?? '').trim() && String(row.PresentMode).trim().toUpperCase() !== 'NA')
  const displaySourceIds = [...new Set(displayedRows.map((row) => row.VidPnSourceId).filter((value) => value !== undefined && value !== null && String(value).trim() !== '' && String(value).trim().toUpperCase() !== 'NA'))]
  const intervalValues = displayedRows.map((row) => number(row.MsBetweenDisplayChange))
    .filter((value) => value !== null && value > 0)
  const cpuBusy = displayedRows.map((row) => number(row.MsCPUBusy)).filter((value) => value !== null)
  const gpuBusy = displayedRows.map((row) => number(row.MsGPUBusy)).filter((value) => value !== null)
  const displayLatency = displayedRows.map((row) => number(row.DisplayLatency)).filter((value) => value !== null)
  const displayedTime = displayedRows.map((row) => number(row.DisplayedTime)).filter((value) => value !== null)
  const reasons = []
  if (missingHeaders.length) reasons.push('PresentMon CSV lacks required fields: ' + missingHeaders.join(', '))
  if (processIds.size === 0) reasons.push('No Edge process family IDs were identified for the isolated browser profile')
  if (targetRows.length === 0) reasons.push('No PresentMon rows matched the isolated Edge process family and scenario time window')
  if (displayedRows.length < 10) reasons.push('Only ' + displayedRows.length + ' displayed frames were captured; at least 10 are required to validate capture')
  if (intervalValues.length < 10) reasons.push('PresentMon did not provide enough valid MsBetweenDisplayChange samples')
  if (swapChainRows.length < 10) reasons.push('Fewer than 10 displayed Edge frames carried a SwapChainAddress and PresentMode')
  if (displaySourceIds.length === 0) reasons.push('PresentMon did not provide a VidPnSourceId for the Edge display frames')

  const intervalSummary = summarizeValues(intervalValues)
  return {
    captureValid: reasons.length === 0,
    reasons,
    totalTargetRows: targetRows.length,
    displayedFrames: displayedRows.length,
    notDisplayedFrames: targetRows.length - displayedRows.length,
    swapChainEvidence: {
      displayedFramesWithSwapChain: swapChainRows.length,
      swapChainAddresses: [...new Set(swapChainRows.map((row) => row.SwapChainAddress))],
      presentModes: [...new Set(swapChainRows.map((row) => row.PresentMode))],
      displaySourceIds,
    },
    processIds: [...new Set(targetRows.map((row) => number(row.ProcessID)).filter((value) => value !== null))],
    displayIntervalMs: intervalSummary,
    displayedTimeMs: summarizeValues(displayedTime),
    cpuBusyMs: summarizeValues(cpuBusy),
    gpuBusyMs: summarizeValues(gpuBusy),
    displayLatencyMs: summarizeValues(displayLatency),
    estimatedDisplayCadenceHz: intervalSummary.p50 ? 1000 / intervalSummary.p50 : null,
    frames: targetRows,
    missingHeaders,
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
    return '<tr><td><strong>' + escapeHtml(scenario.name) + '</strong><small>' + escapeHtml(scenario.description) + '</small></td>'
      + '<td><span class="badge ' + (valid ? 'valid' : 'invalid') + '">' + (valid ? 'Valid frame capture' : 'Capture invalid') + '</span><small>'
      + (present?.displayedFrames ?? 0) + ' displayed frames / ' + (present?.totalTargetRows ?? 0) + ' matched rows</small></td>'
      + '<td>' + formatNumber(present?.estimatedDisplayCadenceHz, 1) + '<small>estimated display cadence (Hz)</small></td>'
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
    + '<div class="panel"><h2>使用说明</h2><p>这是同一设备的首次基线，不设置绝对通过阈值。显示节奏由 PresentMon 的 MsBetweenDisplayChange 样本估算；它不等同于显示器标称刷新率，也不单独代表用户感知流畅度。</p>'
    + '<p>浏览器 LoAF / Long Task 和 CDP 数据用于定位主线程、样式、布局和脚本成本；PresentMon 用于观察 Windows 实际呈现/显示链路。两类指标不可互相替代。</p>'
    + '<p class="muted">原始 CSV 与 JSON 同目录保存。若 PresentMon 没有归属到本次独立 Edge 进程族的有效 DisplayedTime 数据，本报告会明确标记无效。</p></div></body></html>'
}

export function serializeRowsAsCsv(rows) {
  if (!rows.length) return ''
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const cell = (value) => {
    const text = String(value ?? '')
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
  }
  return [headers.join(','), ...rows.map((row) => headers.map((header) => cell(row[header])).join(','))].join('\r\n')
}
