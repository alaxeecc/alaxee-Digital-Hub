<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

const AGENT_ORIGIN = 'http://127.0.0.1:17438'

type RouteMetric = {
  valueMs?: number | null
  connectionSetupMs?: number | null
  responseWaitMs?: number | null
  valueMbps?: number | null
  sampleBytes?: number | null
  sampledAt?: number | null
  freshness: 'fresh' | 'stale' | 'unknown'
  sampleCount?: number
}

type MonitorSnapshot = {
  state: 'active' | 'starting' | 'disconnected'
  updatedAt: string
  sidecarReady: boolean
  refreshIntervalsMs?: { latency: number; download: number }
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

const edgeLatency = computed(() => snapshot.value?.latency?.edgeTunnelSmart)
const vpsLatency = computed(() => snapshot.value?.latency?.vpsVless)
const edgeDownload = computed(() => snapshot.value?.download?.edgeTunnelSmart)
const vpsDownload = computed(() => snapshot.value?.download?.vpsVless)
const trafficState = computed(() => snapshot.value?.traffic?.state ?? 'unknown')
const trafficMessage = computed(() => trafficState.value === 'busy'
  ? '检测到本机网络正在使用，下载测速暂缓；上次有效样本在过期前继续展示。'
  : trafficState.value === 'unknown'
    ? '无法确认本机网络是否空闲，本轮下载测速已跳过。'
    : '本机网络空闲，等待下一轮下载测速。')
const measurementIntervalMinutes = computed(() =>
  Math.round((snapshot.value?.refreshIntervalsMs?.download ?? 900_000) / 60_000),
)
const latestDownloadAt = computed(() => Math.max(
  edgeDownload.value?.sampledAt ?? 0,
  vpsDownload.value?.sampledAt ?? 0,
))
const monitorStatusLabel = computed(() => {
  if (connecting.value || snapshot.value?.state === 'starting') return '正在启动'
  if (connected.value) return '自动监测中'
  if (permissionState.value === 'prompt') return '需要一次浏览器授权'
  if (permissionState.value === 'denied') return '浏览器权限被拒绝'
  if (serviceMissing.value) return '等待本机监测器'
  return '尚未连接'
})
const recommendationLabel = computed(() => {
  if (!connected.value && !snapshot.value) return '等待本机监测器'
  switch (snapshot.value?.recommendation?.route) {
    case 'edgeTunnelSmart': return 'Cloudflare 更快'
    case 'vpsVless': return 'VPS 更快'
    case 'no_clear_winner': return '暂时没有明显胜者'
    default: return '正在收集测速数据'
  }
})
const recommendationDetail = computed(() => {
  const result = snapshot.value?.recommendation
  if (!connected.value && !snapshot.value) return '打开 Home 后会自动连接；首次使用需要允许浏览器访问本机监测服务。'
  if (!result || result.route === 'unknown') {
    if (trafficState.value === 'busy' || trafficState.value === 'unknown') return trafficMessage.value
    return '需要 Cloudflare 与 VPS 在同一轮完成有效下载测速，才会给出最快线路。'
  }
  if (result.route === 'no_clear_winner') return '两条线路的下载速度与网页响应差距都不足 10%，当前没有足够优势支持切换。'
  const winnerDownload = result.route === 'edgeTunnelSmart' ? edgeDownload.value : vpsDownload.value
  const otherDownload = result.route === 'edgeTunnelSmart' ? vpsDownload.value : edgeDownload.value
  const winnerLatency = result.route === 'edgeTunnelSmart' ? edgeLatency.value : vpsLatency.value
  const otherLatency = result.route === 'edgeTunnelSmart' ? vpsLatency.value : edgeLatency.value
  const winnerName = result.route === 'edgeTunnelSmart' ? 'Cloudflare' : 'VPS'
  const downloadLead = winnerDownload?.valueMbps && otherDownload?.valueMbps
    ? Math.round((winnerDownload.valueMbps / otherDownload.valueMbps - 1) * 100)
    : null
  if (result.reason.includes('latency_tradeoff')) {
    return `${winnerName} 下载速度领先约 ${downloadLead ?? '—'}%，因此按下载优先策略推荐；另一条线路的网页响应更快。`
  }
  if (result.reason.includes('latency_breaks_download_tie')) {
    return `两条线路下载速度接近，${winnerName} 的网页响应更快，因此作为综合推荐。`
  }
  const latencyNote = winnerLatency?.valueMs != null && otherLatency?.valueMs != null &&
      winnerLatency.valueMs > otherLatency.valueMs * 1.1
    ? '；另一条线路网页响应更快'
    : ''
  return `${winnerName} 下载速度领先约 ${downloadLead ?? '—'}%，按下载速度优先推荐${latencyNote}。`
})
const routeCards = computed(() => [
  {
    key: 'edgeTunnelSmart',
    label: 'Cloudflare',
    download: edgeDownload.value,
    latency: edgeLatency.value,
    recommended: snapshot.value?.recommendation?.route === 'edgeTunnelSmart',
  },
  {
    key: 'vpsVless',
    label: 'VPS',
    download: vpsDownload.value,
    latency: vpsLatency.value,
    recommended: snapshot.value?.recommendation?.route === 'vpsVless',
  },
])
const trafficPaused = computed(() => trafficState.value !== 'safe')
const measurementTitle = computed(() =>
  `下载测速约每 ${measurementIntervalMinutes.value} 分钟一轮，每条线路按上一轮速度在 1–2 MiB 间自适应；HTTPS TTFB 每 10 秒更新，包含连接建立时间，不是 Ping。`,
)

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
  <section class="network-route-monitor" aria-label="网络线路速度比较">
    <header class="network-monitor-header">
      <div class="network-monitor-heading">
        <span class="network-monitor-kicker">NETWORK ROUTE INTELLIGENCE</span>
        <h2>网络速度比较</h2>
        <p>在本机实际网络路径上比较 Cloudflare 与 VPS</p>
      </div>
      <div class="network-monitor-controls">
        <span class="network-monitor-status" :class="{ 'is-live': connected }">
          <span class="network-monitor-mark" :class="connected ? 'is-live' : 'is-offline'" aria-hidden="true"></span>
          {{ monitorStatusLabel }}
        </span>
        <button
          v-if="connected"
          class="network-monitor-action"
          type="button"
          @click="disconnect()"
        >暂停监测</button>
        <button
          v-else
          class="network-monitor-action"
          type="button"
          :disabled="connecting || permissionState === 'denied'"
          @click="connect(false)"
        >{{ connecting ? '连接中…' : permissionState === 'prompt' ? '授权并连接' : '重新连接' }}</button>
      </div>
    </header>

    <div class="network-monitor-recommendation" :class="{
      'has-winner': ['edgeTunnelSmart', 'vpsVless'].includes(snapshot?.recommendation?.route ?? ''),
      'is-pending': !['edgeTunnelSmart', 'vpsVless', 'no_clear_winner'].includes(snapshot?.recommendation?.route ?? ''),
    }">
      <div class="network-monitor-result-copy">
        <span class="network-monitor-result-label">当前最快线路</span>
        <strong>{{ recommendationLabel }}</strong>
        <p>{{ recommendationDetail }}</p>
      </div>
      <div class="network-monitor-result-meta">
        <span>排序规则：下载速度优先，网页响应辅助</span>
        <span>最近下载测速：{{ formatAge(latestDownloadAt) }}</span>
      </div>
    </div>

    <div class="network-monitor-routes">
      <article
        v-for="route in routeCards"
        :key="route.key"
        class="network-monitor-route-card"
        :class="{ 'is-recommended': route.recommended }"
      >
        <header class="network-monitor-route-header">
          <h3>{{ route.label }}</h3>
          <span v-if="route.recommended" class="network-monitor-winner">当前推荐</span>
        </header>

        <div class="network-monitor-download">
          <span class="network-monitor-metric-label">下载速度</span>
          <strong>{{ formatMbps(route.download?.valueMbps) }}</strong>
          <span class="network-monitor-sample-age">
            {{ route.download?.freshness === 'fresh' ? '有效样本' : route.download?.freshness === 'stale' ? '样本已过期' : '等待测速' }}
            · {{ formatAge(route.download?.sampledAt) }}
            <template v-if="route.download?.sampleCount"> · {{ route.download.sampleCount }} 组样本</template>
          </span>
        </div>

        <div class="network-monitor-latency">
          <div>
            <span class="network-monitor-metric-label">网页响应时间</span>
            <small>HTTPS TTFB · 非 ICMP Ping</small>
          </div>
          <strong>{{ formatMs(route.latency?.valueMs) }}</strong>
        </div>
        <div class="network-monitor-latency-detail">
          连接建立 {{ formatMs(route.latency?.connectionSetupMs) }} · 请求后等待首字节 {{ formatMs(route.latency?.responseWaitMs) }}
        </div>
        <div class="network-monitor-latency-age">
          延迟采样：{{ formatAge(route.latency?.sampledAt) }}
          <template v-if="route.latency?.sampleCount"> · 最近 {{ route.latency.sampleCount }} 次有效样本</template>
        </div>
      </article>
    </div>

    <footer class="network-monitor-footer">
      <span>{{ measurementTitle }}</span>
      <span v-if="connected" :class="{ 'is-warning': trafficPaused }">{{ trafficMessage }}</span>
      <span v-else>{{ errorMessage || '首次浏览器授权完成后，后续打开 Home 会自动连接。' }}</span>
    </footer>
  </section>
</template>

<style scoped>
.network-route-monitor {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  min-width: 0;
  margin: 0 0 16px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 18px;
  background:
    radial-gradient(ellipse at 10% 0%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 56%),
    linear-gradient(135deg, rgba(255,255,255,.045), rgba(255,255,255,.012)),
    var(--surface);
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.network-monitor-header,
.network-monitor-controls,
.network-monitor-route-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.network-monitor-heading { min-width: 0; }
.network-monitor-kicker {
  display: block;
  margin-bottom: 4px;
  color: var(--faint);
  font-size: 9px;
  font-weight: 750;
  letter-spacing: .14em;
}
.network-monitor-heading h2 {
  margin: 0;
  color: var(--text);
  font-size: 16px;
  font-weight: 720;
  letter-spacing: -.02em;
}
.network-monitor-heading p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 11px;
}
.network-monitor-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}
.network-monitor-status.is-live { color: var(--text); }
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
.network-monitor-action {
  flex: 0 0 auto;
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: rgba(255,255,255,.045);
  color: var(--text);
  font-size: 10px;
  font-weight: 650;
  cursor: pointer;
  transition: border-color .16s ease, background .16s ease;
}
.network-monitor-action:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--accent) 48%, var(--border));
  background: var(--surface-strong);
}
.network-monitor-action:disabled { opacity: .55; cursor: wait; }
.network-monitor-recommendation {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  min-width: 0;
  padding: 15px 16px;
  border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--border));
  border-radius: 14px;
  background: color-mix(in srgb, var(--accent) 7%, var(--surface));
}
.network-monitor-recommendation.has-winner {
  border-color: color-mix(in srgb, #63c6a4 38%, var(--border));
  background: color-mix(in srgb, #63c6a4 8%, var(--surface));
}
.network-monitor-recommendation.is-pending { background: rgba(255,255,255,.025); }
.network-monitor-result-copy { min-width: 0; }
.network-monitor-result-label {
  display: block;
  margin-bottom: 3px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 650;
}
.network-monitor-result-copy strong {
  display: block;
  color: var(--text);
  font-size: 21px;
  font-weight: 760;
  letter-spacing: -.03em;
}
.network-monitor-result-copy p {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.55;
}
.network-monitor-result-meta {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  color: var(--faint);
  font-size: 10px;
  text-align: right;
}
.network-monitor-routes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.network-monitor-route-card {
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: rgba(255,255,255,.025);
}
.network-monitor-route-card.is-recommended {
  border-color: color-mix(in srgb, #63c6a4 42%, var(--border));
  background: color-mix(in srgb, #63c6a4 5%, var(--surface));
}
.network-monitor-route-header h3 {
  margin: 0;
  color: var(--text);
  font-size: 13px;
  font-weight: 720;
}
.network-monitor-winner {
  padding: 4px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, #63c6a4 14%, transparent);
  color: #63c6a4;
  font-size: 9px;
  font-weight: 700;
}
.network-monitor-download {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  margin: 12px 0 13px;
}
.network-monitor-metric-label {
  color: var(--muted);
  font-size: 10px;
  font-weight: 650;
}
.network-monitor-download strong {
  color: var(--text);
  font-size: clamp(25px, 3vw, 32px);
  font-weight: 760;
  letter-spacing: -.04em;
  line-height: 1.1;
}
.network-monitor-sample-age,
.network-monitor-latency-age {
  color: var(--faint);
  font-size: 9px;
}
.network-monitor-latency {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.network-monitor-latency > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.network-monitor-latency small {
  color: var(--faint);
  font-size: 9px;
}
.network-monitor-latency strong {
  color: var(--text);
  font-size: 16px;
  font-weight: 720;
}
.network-monitor-latency-detail {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 6px;
  color: var(--faint);
  font-size: 9px;
}
.network-monitor-latency-age { margin-top: 4px; }
.network-monitor-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 16px;
  color: var(--faint);
  font-size: 9px;
  line-height: 1.5;
}
.network-monitor-footer .is-warning { color: #d7a85e; }
@media (max-width: 720px) {
  .network-monitor-recommendation { align-items: flex-start; flex-direction: column; }
  .network-monitor-result-meta { align-items: flex-start; text-align: left; }
}
@media (max-width: 520px) {
  .network-route-monitor { padding: 13px; border-radius: 14px; }
  .network-monitor-header { align-items: flex-start; }
  .network-monitor-controls { align-items: flex-end; flex-direction: column; gap: 7px; }
  .network-monitor-routes { grid-template-columns: 1fr; }
  .network-monitor-result-copy strong { font-size: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .network-monitor-action { transition: none; }
}
</style>
