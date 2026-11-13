<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

const AGENT_ORIGIN = 'http://127.0.0.1:17438'

type RouteMetric = {
  valueMs?: number | null
  valueMbps?: number | null
  sampledAt?: number | null
  freshness: 'fresh' | 'stale' | 'unknown'
  sampleCount?: number
}

type MonitorSnapshot = {
  state: 'active' | 'starting' | 'disconnected'
  updatedAt: string
  sidecarReady: boolean
  latency: { vpsVless: RouteMetric; edgeTunnelSmart: RouteMetric }
  download: { vpsVless: RouteMetric; edgeTunnelSmart: RouteMetric }
  recommendation: { route: string; reason: string; updatedAt: number | null }
  traffic: { state: 'safe' | 'busy' | 'unknown'; bytesPerSecond: number | null }
  lastError: string | null
}

type LoopbackRequestInit = RequestInit & { targetAddressSpace: 'loopback' }

const permissionState = ref<'granted' | 'prompt' | 'denied' | 'unsupported'>('unsupported')
const connected = ref(false)
const connecting = ref(false)
const serviceMissing = ref(false)
const errorMessage = ref('')
const snapshot = ref<MonitorSnapshot | null>(null)
const recentlyGranted = ref(false)
const manuallyPaused = ref(false)
let pollTimer: number | undefined
let reconnectTimer: number | undefined
let permissionStatus: PermissionStatus | null = null
let pageWasVisible = true

function requestOptions(method: 'GET' | 'POST', keepalive = false): LoopbackRequestInit {
  return {
    method,
    mode: 'cors',
    cache: 'no-store',
    credentials: 'omit',
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
    body: method === 'POST' ? '{}' : undefined,
    keepalive,
    signal: keepalive ? undefined : AbortSignal.timeout(method === 'POST' ? 75_000 : 5_000),
    targetAddressSpace: 'loopback',
  } as LoopbackRequestInit
}

async function callAgent(path: string, method: 'GET' | 'POST' = 'GET', keepalive = false) {
  const response = await fetch(`${AGENT_ORIGIN}${path}`, requestOptions(method, keepalive))
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null
  if (!response.ok) {
    const reason = typeof payload?.reason === 'string' ? payload.reason : `http_${response.status}`
    const error = new Error(reason) as Error & { payload?: Record<string, unknown> }
    error.payload = payload ?? undefined
    throw error
  }
  return payload
}

async function queryLoopbackPermission() {
  if (!navigator.permissions?.query) {
    permissionState.value = 'unsupported'
    return
  }
  try {
    const queryPermission = navigator.permissions.query as unknown as (
      descriptor: { name: string },
    ) => Promise<PermissionStatus>
    permissionStatus = await queryPermission({ name: 'loopback-network' })
    permissionState.value = permissionStatus.state as 'granted' | 'prompt' | 'denied'
    permissionStatus.addEventListener('change', handlePermissionChange)
  } catch {
    permissionState.value = 'unsupported'
  }
}

function handlePermissionChange() {
  const next = permissionStatus?.state
  if (next === 'granted' || next === 'prompt' || next === 'denied') {
    permissionState.value = next
    if (next === 'denied') {
      stopPolling()
      connected.value = false
    }
  }
}

function mapErrorMessage(reason: string) {
  const messages: Record<string, string> = {
    active_mihomo_core_not_unique: '检测到多个 Mihomo Core，已停止启动以避免连接错误实例。',
    active_mihomo_core_unavailable: '无法确认唯一运行中的 Mihomo Smart Core，监测已停止。',
    vps_profile_or_core_changed: '检测到 VPS 当前配置已变化，监测已自动停止。',
    vps_core_restarted_or_stopped: '检测到 VPS Core 已重启或停止，监测已自动停止。',
    vps_core_identity_unavailable: '无法确认当前 VPS Core 身份，监测已停止。',
    vps_proxy_port_not_ready: 'VPS 代理端口不可用，监测已自动停止。',
    sidecar_stop_unconfirmed: '独立测速 Core 未能确认停止，请先检查本机监测器状态。',
    alaxee_vps_must_remain_current_profile: '请先在 Clash Party 中恢复 Alaxee VPS 当前配置。',
    verified_edge_sidecar_not_found: '没有找到已验证的 EdgeTunnel 独立配置。',
    multiple_verified_edge_sidecars_found: '发现多个 EdgeTunnel 配置副本，无法安全确定使用哪一个。',
    sidecar_config_validation_failed: 'EdgeTunnel 独立配置校验未通过。',
    sidecar_required_port_already_in_use: '测速端口已被其他进程占用。',
    download_test_paused_user_traffic: '检测到较高网络流量，已暂停下载测速。',
    download_test_paused_network_activity_unknown: '无法确认当前网络空闲状态，已暂停下载测速。',
    smart_route_not_verified: 'Cloudflare 路由尚未通过运行时规则计数验证。',
    windows_only: '本机测速器需要在 Windows 上运行。',
  }
  return messages[reason] ?? '本机监测暂时不可用，稍后会自动重试。'
}

function isLoopbackPermissionDenied() {
  return permissionState.value === 'denied'
}

function stopPolling() {
  if (pollTimer !== undefined) window.clearTimeout(pollTimer)
  pollTimer = undefined
}

function stopAutoReconnect() {
  if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer)
  reconnectTimer = undefined
}

function scheduleAutoReconnect() {
  stopAutoReconnect()
  if (manuallyPaused.value || permissionState.value !== 'granted') return
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = undefined
    if (manuallyPaused.value || connected.value || connecting.value) return
    void connect(true)
  }, 15_000)
}

async function loadSnapshot() {
  try {
    const payload = await callAgent('/v1/status') as unknown as MonitorSnapshot
    snapshot.value = payload
    connected.value = payload.state === 'active' || payload.state === 'starting'
    serviceMissing.value = false
    if (connected.value) stopAutoReconnect()
    else if (permissionState.value === 'granted' && recentlyGranted.value && !manuallyPaused.value) scheduleAutoReconnect()
    if (payload.lastError) errorMessage.value = mapErrorMessage(payload.lastError)
    else errorMessage.value = ''
  } catch (error) {
    serviceMissing.value = true
    connected.value = false
    errorMessage.value = error instanceof Error && error.message === 'Failed to fetch'
      ? '本机监测服务尚未就绪，正在自动重试。'
      : '无法读取本机监测状态。'
    stopPolling()
    scheduleAutoReconnect()
  }
}

function schedulePoll() {
  stopPolling()
  if (!connected.value) return
  pollTimer = window.setTimeout(async () => {
    await loadSnapshot()
    schedulePoll()
  }, 5000)
}

async function connect(automatic = false) {
  if (connecting.value || connected.value) return
  if (permissionState.value === 'denied') {
    errorMessage.value = '浏览器已禁止本站访问本机服务。请在地址栏的网站权限中允许“环回网络访问”。'
    return
  }
  if (!automatic) {
    recentlyGranted.value = true
    manuallyPaused.value = false
  }
  connecting.value = true
  serviceMissing.value = false
  errorMessage.value = ''
  try {
    const payload = await callAgent('/v1/session/start', 'POST') as unknown as MonitorSnapshot
    snapshot.value = payload
    connected.value = payload.state === 'active' || payload.state === 'starting'
    serviceMissing.value = false
    await queryLoopbackPermission()
    schedulePoll()
  } catch (error) {
    await queryLoopbackPermission()
    const reason = error instanceof Error ? error.message : 'unknown'
    const errorPayload = (error as Error & { payload?: Record<string, unknown> }).payload
    if (errorPayload?.status && typeof errorPayload.status === 'object') {
      snapshot.value = errorPayload.status as MonitorSnapshot
    }
    serviceMissing.value = reason === 'Failed to fetch' || reason === 'Load failed' || reason === 'NetworkError'
    errorMessage.value = isLoopbackPermissionDenied()
      ? '浏览器已拒绝环回网络访问，请在本站权限中重新允许。'
      : serviceMissing.value
        ? '本机监测服务尚未就绪，正在自动重试。'
        : mapErrorMessage(reason)
  } finally {
    connecting.value = false
    if (connected.value) stopAutoReconnect()
    else if (serviceMissing.value && !manuallyPaused.value) scheduleAutoReconnect()
  }
}

async function disconnect(manual = true) {
  if (manual) manuallyPaused.value = true
  stopPolling()
  stopAutoReconnect()
  connected.value = false
  try {
    await callAgent('/v1/session/stop', 'POST', true)
  } catch {
    // The agent also stops the isolated Core when the page heartbeat expires.
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    pageWasVisible = false
    return
  }
  if (!pageWasVisible) {
    pageWasVisible = true
    if (permissionState.value === 'granted' && recentlyGranted.value && !manuallyPaused.value) {
      void (async () => {
        await loadSnapshot()
        if (!connected.value) await connect(true)
        else schedulePoll()
      })()
    }
  }
}

function formatMs(value: number | null | undefined) {
  if (!Number.isFinite(value)) return '—'
  return value! >= 1000 ? `${(value! / 1000).toFixed(2)} s` : `${Math.round(value!)} ms`
}

function formatMbps(value: number | null | undefined) {
  return Number.isFinite(value) ? `${value!.toFixed(1)} Mbps` : '—'
}

function formatAge(timestamp: number | null | undefined) {
  if (!timestamp || !Number.isFinite(timestamp)) return '尚无数据'
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (seconds < 5) return '刚刚更新'
  if (seconds < 60) return `${seconds} 秒前`
  return `${Math.floor(seconds / 60)} 分钟前`
}

const recommendationLabel = computed(() => {
  switch (snapshot.value?.recommendation?.route) {
    case 'edgeTunnelSmart': return '推荐 Cloudflare'
    case 'vpsVless': return '推荐 VPS VLESS'
    case 'split_advantage': return '两条线路各有优势'
    case 'no_clear_winner': return '当前没有明显胜者'
    default: return '等待实时数据'
  }
})

const edgeLatency = computed(() => snapshot.value?.latency?.edgeTunnelSmart)
const vpsLatency = computed(() => snapshot.value?.latency?.vpsVless)
const edgeDownload = computed(() => snapshot.value?.download?.edgeTunnelSmart)
const vpsDownload = computed(() => snapshot.value?.download?.vpsVless)
const trafficState = computed(() => snapshot.value?.traffic?.state ?? 'unknown')
const trafficMessage = computed(() => trafficState.value === 'busy' ? '检测到用户网络活动，下载测速已暂停' : '无法确认网络空闲状态，下载测速已跳过')
const measurementTitle = computed(() => `延迟：${formatAge(edgeLatency.value?.sampledAt)}；下载：${formatAge(edgeDownload.value?.sampledAt)}。延迟约每 10 秒更新，下载测速约每 120 秒更新，网络繁忙时自动跳过。`)
const trafficPaused = computed(() => trafficState.value !== 'safe')

onMounted(async () => {
  document.addEventListener('visibilitychange', handleVisibilityChange)
  await queryLoopbackPermission()
  if (permissionState.value === 'granted') {
    recentlyGranted.value = true
    await connect(true)
  }
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  permissionStatus?.removeEventListener('change', handlePermissionChange)
  stopPolling()
  stopAutoReconnect()
  if (connected.value) void disconnect(false)
})
</script>

<template>
  <section class="network-route-monitor" :class="{ 'is-connected': connected }" aria-label="实时网络线路监测" :title="measurementTitle">
    <span class="network-monitor-mark" :class="connected ? 'is-live' : 'is-offline'" aria-hidden="true"></span>
    <span class="network-monitor-title">线路</span>

    <template v-if="connected && snapshot">
      <span class="network-monitor-recommendation" :class="{ 'has-winner': ['edgeTunnelSmart', 'vpsVless'].includes(snapshot.recommendation.route) }">
        {{ recommendationLabel }}
      </span>
      <span class="network-monitor-route"><b>Cloudflare</b> {{ formatMs(edgeLatency?.valueMs) }} <i>/</i> {{ formatMbps(edgeDownload?.valueMbps) }}</span>
      <span class="network-monitor-route"><b>VPS</b> {{ formatMs(vpsLatency?.valueMs) }} <i>/</i> {{ formatMbps(vpsDownload?.valueMbps) }}</span>
      <span class="network-monitor-time">{{ formatAge(edgeLatency?.sampledAt) }}</span>
      <button class="network-monitor-action" type="button" @click="disconnect()">暂停</button>
    </template>

    <template v-else>
      <span class="network-monitor-message">
        {{ connecting ? '正在启动独立监测…' : errorMessage || '本机实时监测尚未连接' }}
      </span>
      <span v-if="permissionState === 'denied'" class="network-monitor-hint">请在网站设置中允许环回网络访问</span>
      <span v-else-if="serviceMissing" class="network-monitor-hint">Windows 本机测速器尚未运行</span>
      <button class="network-monitor-action" type="button" :disabled="connecting || permissionState === 'denied'" @click="connect(false)">
        {{ connecting ? '连接中' : permissionState === 'prompt' ? '授权并连接' : '连接监测' }}
      </button>
    </template>

    <span v-if="trafficPaused && connected" class="network-monitor-traffic" :title="trafficMessage">{{ trafficState === 'busy' ? '下载测速暂停' : '测速状态未知' }}</span>
  </section>
</template>

<style scoped>
.network-route-monitor {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-width: 0;
  max-width: 760px;
  flex: 1 1 560px;
  padding: 5px 9px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: linear-gradient(120deg, rgba(255,255,255,.045), rgba(255,255,255,.012)), var(--surface);
  color: var(--muted);
  font-size: 10px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}
.network-monitor-mark {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 50%;
  background: var(--faint);
}
.network-monitor-mark.is-live {
  background: #63c6a4;
  box-shadow: 0 0 9px rgba(99,198,164,.62);
}
.network-monitor-title {
  flex: 0 0 auto;
  color: var(--faint);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .08em;
}
.network-monitor-recommendation {
  flex: 0 1 auto;
  overflow: hidden;
  color: var(--muted);
  font-size: 9px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.network-monitor-recommendation.has-winner { color: var(--text); }
.network-monitor-route {
  flex: 0 0 auto;
  color: var(--muted);
  white-space: nowrap;
}
.network-monitor-route b { color: var(--text); font-size: 9px; }
.network-monitor-route i { margin: 0 3px; color: var(--faint); font-style: normal; }
.network-monitor-time,
.network-monitor-hint {
  flex: 0 1 auto;
  color: var(--faint);
  font-size: 9px;
  white-space: nowrap;
}
.network-monitor-message {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  color: var(--muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.network-monitor-traffic {
  flex: 0 0 auto;
  color: #ddb77e;
  font-size: 9px;
  white-space: nowrap;
}
.network-monitor-action {
  flex: 0 0 auto;
  padding: 5px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(255,255,255,.045);
  color: var(--text);
  font-size: 9px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color .16s ease, background .16s ease;
}
.network-monitor-action:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--accent) 48%, var(--border));
  background: var(--surface-strong);
}
.network-monitor-action:disabled { opacity: .55; cursor: wait; }
@media (max-width: 1100px) {
  .network-route-monitor { gap: 6px; flex-basis: 440px; }
  .network-monitor-time { display: none; }
}
@media (max-width: 900px) {
  :global(.home-toolbar) { flex-wrap: wrap; }
  .network-route-monitor { order: 3; flex: 1 0 100%; max-width: none; justify-content: flex-start; }
  .network-monitor-hint { display: none; }
}
@media (max-width: 520px) {
  .network-monitor-recommendation { display: none; }
  .network-monitor-route { font-size: 9px; }
}
</style>
