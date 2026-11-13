import { getCalendarEvent } from './calendar.js'

const artwork = await fetch('./screen-artwork.svg', { cache: 'no-store' })
if (!artwork.ok) throw new Error('Unable to load screen artwork: ' + artwork.status)
document.querySelector('#screen').innerHTML = await artwork.text()

const $ = (id) => document.getElementById(id)
const agentBases = ['http://127.0.0.1:17438', 'http://localhost:17438']
let agentBase = agentBases[0]
let connected = false
let pollTimer = null
let toastTimer = null
let wallpaperUrl = null

const demo = {
  download: {
    edgeTunnelSmart: { valueMbps: 85.2, freshness: 'fresh' },
    vpsVless: { valueMbps: 72.4, freshness: 'fresh' },
  },
  latency: {
    edgeTunnelSmart: { valueMs: 84, freshness: 'fresh' },
    vpsVless: { valueMs: 69, freshness: 'fresh' },
  },
  recommendation: { route: 'edgeTunnelSmart' },
  traffic: { uploadBytesPerSecond: 12.3 * 1024, downloadBytesPerSecond: 28.7 * 1024 },
}
let showingDemo = true

function pad(n) { return String(n).padStart(2, '0') }
function setText(id, value) {
  const node = $(id)
  if (node) node.textContent = value == null ? '—' : String(value)
}
function setVisible(id, visible) {
  const node = $(id)
  if (node) node.setAttribute('display', visible ? 'inline' : 'none')
}
function updateClock() {
  const now = new Date()
  setText('clock', pad(now.getHours()) + ':' + pad(now.getMinutes()))
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  setText('calendar-date-line', (now.getMonth() + 1) + '月' + now.getDate() + '日　' + weekdays[now.getDay()])
  const event = getCalendarEvent(now)
  setText('calendar-event-text', event)
  setVisible('calendar-event-slot', Boolean(event))
  setText('updatedAt', '更新于 ' + pad(now.getHours()) + ':' + pad(now.getMinutes()))
}
updateClock()
setInterval(updateClock, 1000)

function showToast(message) {
  const node = $('toast')
  node.textContent = message
  node.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => node.classList.remove('show'), 2300)
}

function formatRate(value, unitId, numberId) {
  if (!Number.isFinite(value) || value < 0) {
    setText(numberId, '—')
    setText(unitId, '')
  } else if (value >= 1024 * 1024) {
    setText(numberId, (value / (1024 * 1024)).toFixed(1))
    setText(unitId, 'MB/s')
  } else {
    setText(numberId, (value / 1024).toFixed(1))
    setText(unitId, 'KB/s')
  }
}

function renderStatus(payload, preview = false) {
  const download = payload?.download ?? {}
  const latency = payload?.latency ?? {}
  const edgeSpeed = download.edgeTunnelSmart?.freshness === 'fresh' ? download.edgeTunnelSmart.valueMbps : null
  const vpsSpeed = download.vpsVless?.freshness === 'fresh' ? download.vpsVless.valueMbps : null
  const edgeLatency = latency.edgeTunnelSmart?.freshness === 'fresh' ? latency.edgeTunnelSmart.valueMs : null
  const vpsLatency = latency.vpsVless?.freshness === 'fresh' ? latency.vpsVless.valueMs : null

  setText('cloudflareSpeed', Number.isFinite(edgeSpeed) ? Number(edgeSpeed).toFixed(1) : '—')
  setText('vpsSpeed', Number.isFinite(vpsSpeed) ? Number(vpsSpeed).toFixed(1) : '—')
  setText('cloudflareLatencyValue', Number.isFinite(edgeLatency) ? Math.round(edgeLatency) : '—')
  setText('vpsLatencyValue', Number.isFinite(vpsLatency) ? Math.round(vpsLatency) : '—')

  const traffic = payload?.traffic ?? {}
  // Only directional adapter counters are valid here. Never substitute aggregate bytesPerSecond.
  formatRate(traffic.uploadBytesPerSecond, 'uploadUnit', 'uploadRate')
  formatRate(traffic.downloadBytesPerSecond, 'downloadUnit', 'downloadRate')

  const winner = payload?.recommendation?.route
  setVisible('cloudflareWinner', winner === 'edgeTunnelSmart')
  setVisible('vpsWinner', winner === 'vpsVless')

  const active = payload?.state === 'active' && payload?.sidecarReady
  setText('monitorStatus', active ? '实时监测' : preview ? '预览数据' : '等待连接')
  $('monitorDot')?.setAttribute('fill', active ? '#76E3A7' : '#D9B96F')
  if (payload?.updatedAt) {
    const time = new Date(payload.updatedAt)
    if (!Number.isNaN(time.getTime())) setText('updatedAt', '更新于 ' + pad(time.getHours()) + ':' + pad(time.getMinutes()))
  }
}

renderStatus(demo, true)


function formatGiB(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return null
  const value = bytes / (1024 ** 3)
  return String(Number(value.toFixed(1)))
}

function setRingProgress(id, percent) {
  const node = $(id)
  if (!node) return
  const circumference = 2 * Math.PI * 74
  if (!Number.isFinite(percent)) {
    node.setAttribute('stroke-dasharray', '0 ' + circumference.toFixed(1))
    return
  }
  const progress = circumference * Math.max(0, Math.min(100, percent)) / 100
  node.setAttribute('stroke-dasharray', progress.toFixed(1) + ' ' + (circumference - progress).toFixed(1))
}

function setMemoryBar(id, startX, y, width, percent) {
  const node = $(id)
  if (!node) return
  const safePercent = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0
  node.setAttribute('d', 'M' + startX + ' ' + y + ' H' + (startX + width * safePercent / 100).toFixed(1))
}

function renderSystemMetrics(metrics) {
  const cpu = metrics?.cpu ?? {}
  const gpu = metrics?.gpu ?? {}
  const memory = metrics?.memory ?? {}

  setText('cpuTemp', Number.isFinite(cpu.temperatureC) ? Math.round(cpu.temperatureC) + '°' : '—')
  setText('cpuLoad', Number.isFinite(cpu.usagePercent) ? Math.round(cpu.usagePercent) + '%' : '—')
  setRingProgress('cpuArc', cpu.usagePercent)

  setText('gpuTemp', Number.isFinite(gpu.temperatureC) ? Math.round(gpu.temperatureC) + '°' : '—')
  setText('gpuLoad', Number.isFinite(gpu.usagePercent) ? Math.round(gpu.usagePercent) + '%' : '—')
  setRingProgress('gpuArc', gpu.usagePercent)

  const ramUsed = formatGiB(memory.usedBytes)
  const ramTotal = formatGiB(memory.totalBytes)
  setText('ramUsed', ramUsed)
  setText('ramTotal', ramTotal === null ? '—' : ramTotal + ' GB')
  setText('ramPercent', Number.isFinite(memory.usagePercent) ? Math.round(memory.usagePercent) + '%' : '—')
  setMemoryBar('ramTrackFill', 57, 1188, 298, memory.usagePercent)

  const vramUsed = formatGiB(gpu.vramUsedBytes)
  const vramTotal = formatGiB(gpu.vramTotalBytes)
  setText('vramUsed', vramUsed)
  setText('vramTotal', vramTotal === null ? '—' : vramTotal + ' GB')
  const vramPercent = Number.isFinite(gpu.vramUsedBytes) &&
    Number.isFinite(gpu.vramTotalBytes) && gpu.vramTotalBytes > 0
    ? gpu.vramUsedBytes / gpu.vramTotalBytes * 100 : null
  setText('vramPercent', Number.isFinite(vramPercent) ? Math.round(vramPercent) + '%' : '—')
  setMemoryBar('vramTrackFill', 404, 1188, 260, vramPercent)
}

let systemPollInFlight = false
async function pollSystemMetrics() {
  if (systemPollInFlight) return
  systemPollInFlight = true
  try {
    const response = await fetch('/api/system', {
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
    })
    if (!response.ok) throw new Error('system_metrics_http_' + response.status)
    renderSystemMetrics(await response.json())
  } catch {
    renderSystemMetrics(null)
  } finally {
    systemPollInFlight = false
  }
}

renderSystemMetrics(null)
setText('weatherTemp', '—')
setText('weatherText', '未接入')
void pollSystemMetrics()
setInterval(pollSystemMetrics, 5000)

async function requestAgent(path, options = {}) {
  let lastError
  for (const base of agentBases) {
    try {
      const response = await fetch(base + path, {
        ...options,
        mode: 'cors',
        cache: 'no-store',
        signal: AbortSignal.timeout(path === '/v1/session/start' ? 45000 : 5000),
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      agentBase = base
      return await response.json()
    } catch (error) {
      lastError = error
    }
  }
  throw lastError ?? new Error('无法连接本机网络监控')
}

async function pollAgent() {
  if (!connected) return
  try {
    const payload = await requestAgent('/v1/status')
    renderStatus(payload)
    $('settingsStatus').textContent = payload.lastError
      ? '检测异常：' + payload.lastError
      : '监测状态：' + payload.state
  } catch (error) {
    connected = false
    clearInterval(pollTimer)
    pollTimer = null
    $('settingsStatus').textContent = '连接中断：' + (error.message || '无法读取本机 Agent')
    setText('monitorStatus', '连接中断')
    $('monitorDot')?.setAttribute('fill', '#D9B96F')
  }
}

async function connectNetwork() {
  $('connectNetwork').disabled = true
  $('settingsStatus').textContent = '正在启动本机监控……首次连接可能需要几秒钟。'
  try {
    await requestAgent('/v1/health')
    const payload = await requestAgent('/v1/session/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    connected = true
    showingDemo = false
    renderStatus(payload)
    clearInterval(pollTimer)
    pollTimer = setInterval(pollAgent, 10000)
    await pollAgent()
    showToast('已连接本机网络监控')
  } catch (error) {
    connected = false
    $('settingsStatus').textContent = '无法连接：' + (error.message || '本机 Agent 不可用')
    showToast('连接失败，请确认本机 Agent 已启动')
  } finally {
    $('connectNetwork').disabled = false
  }
}

async function disconnectNetwork() {
  clearInterval(pollTimer)
  pollTimer = null
  let stopped = true
  if (connected) {
    try {
      await requestAgent('/v1/session/stop', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
    } catch (error) {
      stopped = false
      $('settingsStatus').textContent = '停止未确认：' + error.message
    }
  }
  connected = false
  if (stopped) {
    showingDemo = false
    renderStatus({ state: 'disconnected', download: {}, latency: {}, traffic: {}, recommendation: { route: 'unknown' } })
    $('settingsStatus').textContent = '监控已停止。'
  }
  showToast(stopped ? '已停止监控' : '未能确认监控已停止')
}

function applyTextTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark'
  document.body.dataset.theme = next
  $('screenArtwork').setAttribute('data-theme', next)
  $('toggleTextTheme').textContent = '文字颜色：' + (next === 'light' ? '深色' : '浅色')
  try { localStorage.setItem('alaxee-monitor-text-theme', next) } catch {}
}
try { applyTextTheme(localStorage.getItem('alaxee-monitor-text-theme') || 'dark') }
catch { applyTextTheme('dark') }

function openSettings() { $('settings').hidden = false }
function closeSettings() { $('settings').hidden = true }

const dbName = 'alaxee-monitor-local'
const storeName = 'wallpapers'
function openWallpaperDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
async function wallpaperRequest(mode, action, value) {
  const db = await openWallpaperDb()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      const store = tx.objectStore(storeName)
      const req = action === 'put' ? store.put(value, 'active') : action === 'delete' ? store.delete('active') : store.get('active')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      tx.oncomplete = () => db.close()
      tx.onerror = () => { db.close(); reject(tx.error) }
    })
  } catch (error) {
    db.close()
    throw error
  }
}
function applyWallpaper(file) {
  if (wallpaperUrl) URL.revokeObjectURL(wallpaperUrl)
  wallpaperUrl = URL.createObjectURL(file)
  const video = $('wallpaperVideo')
  const image = $('wallpaperImage')
  const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|ogg)$/i.test(file.name || '')
  if (isVideo) {
    image.style.display = 'none'
    image.removeAttribute('src')
    video.src = wallpaperUrl
    video.style.display = 'block'
    video.play().catch(() => showToast('视频无法自动播放，请重新选择'))
  } else {
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.style.display = 'none'
    image.src = wallpaperUrl
    image.style.display = 'block'
  }
}
async function restoreWallpaper() {
  try {
    const saved = await wallpaperRequest('readonly', 'get')
    if (saved?.blob) applyWallpaper(new File([saved.blob], saved.name || 'wallpaper', { type: saved.type || saved.blob.type }))
  } catch {}
}
restoreWallpaper()

$('updatedAt').addEventListener('click', openSettings)
$('brandWordmark').addEventListener('click', openSettings)
$('closeSettings').addEventListener('click', closeSettings)
$('connectNetwork').addEventListener('click', connectNetwork)
$('disconnectNetwork').addEventListener('click', disconnectNetwork)
$('chooseBackground').addEventListener('click', () => $('backgroundPicker').click())
$('backgroundPicker').addEventListener('change', async (event) => {
  const file = event.target.files?.[0]
  if (!file) return
  applyWallpaper(file)
  try {
    await wallpaperRequest('readwrite', 'put', { blob: file, type: file.type, name: file.name })
    showToast('背景已保存在本机')
  } catch (error) {
    showToast('背景未能保存：' + error.message)
  }
  closeSettings()
  event.target.value = ''
})
$('removeBackground').addEventListener('click', async () => {
  try { await wallpaperRequest('readwrite', 'delete') } catch {}
  if (wallpaperUrl) URL.revokeObjectURL(wallpaperUrl)
  wallpaperUrl = null
  $('wallpaperVideo').pause()
  $('wallpaperVideo').removeAttribute('src')
  $('wallpaperVideo').load()
  $('wallpaperVideo').style.display = 'none'
  $('wallpaperImage').removeAttribute('src')
  $('wallpaperImage').style.display = 'none'
  closeSettings()
  showToast('已清除背景')
})
$('toggleTextTheme').addEventListener('click', () => {
  applyTextTheme(document.body.dataset.theme === 'light' ? 'dark' : 'light')
})
async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
    else await document.exitFullscreen()
  } catch { showToast('浏览器未允许切换全屏') }
}
document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const key = event.key.toLowerCase()
  if (key === 'b') $('backgroundPicker').click()
  if (key === 's') $('settings').hidden ? openSettings() : closeSettings()
  if (key === 'f') toggleFullscreen()
  if (key === 'escape') closeSettings()
})
window.addEventListener('pagehide', () => {
  if (connected) {
    try { navigator.sendBeacon(agentBase + '/v1/session/stop', new Blob(['{}'], { type: 'application/json' })) } catch {}
  }
  if (wallpaperUrl) URL.revokeObjectURL(wallpaperUrl)
})
