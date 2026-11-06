<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { AlertCircle, CheckCircle2, Link2, Mail, RefreshCw, ShieldCheck, Unlink } from '@lucide/vue'
import type { Provider, UserIdentity } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'

const { user } = useAuth()

const identities = ref<UserIdentity[]>([])
const loading = ref(false)
const refreshing = ref(false)
const linkingProvider = ref<string | null>(null)
const unlinkingIdentity = ref<string | null>(null)
const resettingPassword = ref(false)
const statusMessage = ref('')
const errorMessage = ref('')

const providerOptions = [
  { id: 'google', label: 'Google', description: '使用已关联的 Google 账户登录' },
  { id: 'custom:qq', label: 'QQ', description: '使用已关联的 QQ 账户登录' },
  { id: 'custom:wechat', label: '微信', description: '使用已关联的微信账户登录' },
] as const

const emailVerified = computed(() => Boolean(user.value?.email_confirmed_at))
const canUnlinkSocialIdentity = computed(() => identities.value.length > 1)

const emailIdentity = computed(() =>
  identities.value.find((identity) => identity.provider === 'email') ?? null,
)

function providerLabel(provider: string): string {
  const known: Record<string, string> = {
    email: '邮箱与密码',
    google: 'Google',
    qq: 'QQ',
    'custom:qq': 'QQ',
    wechat: '微信',
    'custom:wechat': '微信',
    github: 'GitHub',
    apple: 'Apple',
    discord: 'Discord',
    microsoft: 'Microsoft',
  }
  return known[provider] || provider
}

function identityDetail(identity: UserIdentity): string {
  const metadata = (identity.identity_data || {}) as Record<string, unknown>
  for (const key of ['email', 'name', 'preferred_username', 'nickname']) {
    const value = metadata[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function findProviderIdentity(providerId: string): UserIdentity | undefined {
  const shortId = providerId.replace(/^custom:/, '')
  return identities.value.find((identity) =>
    identity.provider === providerId || identity.provider === shortId,
  )
}

function providerIsLinked(providerId: string): boolean {
  return Boolean(findProviderIdentity(providerId))
}

function readableAuthError(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error || '未知错误')
  const normalized = detail.toLowerCase()

  if (normalized.includes('manual') && normalized.includes('link')) {
    return '当前 Supabase 项目尚未启用手动身份关联。请在 Auth 设置中启用 Enable Manual Linking 后重试。'
  }
  if (normalized.includes('provider') && (normalized.includes('not enabled') || normalized.includes('unsupported'))) {
    return '此登录服务尚未在 Supabase Auth 中启用，或 OAuth 客户端配置不完整。'
  }
  if (normalized.includes('identity') && (normalized.includes('already') || normalized.includes('exists'))) {
    return '这个第三方账户已关联到其他账户，不能直接覆盖。请先验证两个账户的归属，再处理账户合并。'
  }
  return detail
}

async function loadIdentities(showLoader = true) {
  const accountId = user.value?.id
  if (!accountId) {
    identities.value = []
    return
  }

  if (showLoader) loading.value = true
  errorMessage.value = ''
  try {
    const { data, error } = await supabase.auth.getUserIdentities()
    if (error) throw error
    if (user.value?.id !== accountId) return
    identities.value = data?.identities ?? []
  } catch (error) {
    if (user.value?.id === accountId) errorMessage.value = readableAuthError(error)
  } finally {
    if (showLoader) loading.value = false
    refreshing.value = false
  }
}

async function refreshIdentities() {
  if (refreshing.value || loading.value) return
  refreshing.value = true
  await loadIdentities(false)
}

async function linkProvider(providerId: string) {
  if (!user.value || linkingProvider.value) return
  if (providerIsLinked(providerId)) return

  linkingProvider.value = providerId
  statusMessage.value = ''
  errorMessage.value = ''
  try {
    const { data, error } = await supabase.auth.linkIdentity({
      provider: providerId as Provider,
      options: { redirectTo: `${window.location.origin}/settings` },
    })
    if (error) throw error
    if (!data?.url) {
      await loadIdentities(false)
      statusMessage.value = '身份关联请求已完成。'
    }
  } catch (error) {
    errorMessage.value = readableAuthError(error)
  } finally {
    linkingProvider.value = null
  }
}

async function unlinkIdentity(identity: UserIdentity) {
  if (!user.value || unlinkingIdentity.value) return
  if (identity.provider === 'email' || identities.value.length < 2) return

  const label = providerLabel(identity.provider)
  if (!window.confirm(`确定解除 ${label} 与当前 ALAXEE 账户的关联吗？解除后仍可使用其他已关联方式登录。`)) return

  unlinkingIdentity.value = identity.id
  statusMessage.value = ''
  errorMessage.value = ''
  try {
    const { error } = await supabase.auth.unlinkIdentity(identity)
    if (error) throw error
    await loadIdentities(false)
    statusMessage.value = `${label} 已解除关联。`
  } catch (error) {
    errorMessage.value = readableAuthError(error)
  } finally {
    unlinkingIdentity.value = null
  }
}

async function sendPasswordReset() {
  const email = user.value?.email?.trim()
  if (!email || resettingPassword.value) return

  resettingPassword.value = true
  statusMessage.value = ''
  errorMessage.value = ''
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
    statusMessage.value = `密码重置邮件已发送至 ${email}。`
  } catch (error) {
    errorMessage.value = readableAuthError(error)
  } finally {
    resettingPassword.value = false
  }
}

onMounted(() => loadIdentities())
</script>

<template>
  <section class="account-security content-card glass-panel" aria-labelledby="account-security-title">
    <header class="security-heading">
      <div>
        <span class="eyebrow">ACCOUNT & SECURITY</span>
        <h2 id="account-security-title">账户与安全</h2>
        <p>管理这个 ALAXEE 账户的登录方式。Start、Proxy 和 SteamHub 将共享同一个账户身份。</p>
      </div>
      <ShieldCheck :size="26" class="security-heading-icon" />
    </header>

    <div class="primary-account">
      <span class="primary-account-icon"><Mail :size="19" /></span>
      <div class="primary-account-copy">
        <strong>{{ user?.email || '未设置邮箱' }}</strong>
        <span>{{ emailVerified ? '邮箱已验证' : '邮箱尚未验证' }} · 主账户</span>
      </div>
      <span class="primary-account-state" :class="{ verified: emailVerified }">
        <CheckCircle2 v-if="emailVerified" :size="14" />
        <AlertCircle v-else :size="14" />
        {{ emailVerified ? '已验证' : '待验证' }}
      </span>
    </div>

    <div class="security-section-heading">
      <div><strong>已关联的登录身份</strong><small>所有身份对应同一个 ALAXEE 用户 ID，不会各自创建一套个人数据。</small></div>
      <button class="security-refresh" type="button" :disabled="loading || refreshing" @click="refreshIdentities" aria-label="刷新身份列表">
        <RefreshCw :size="14" :class="{ spinning: refreshing }" />
      </button>
    </div>

    <div v-if="loading" class="security-loading" role="status">正在读取账户身份…</div>
    <div v-else class="identity-list">
      <article v-if="emailIdentity" class="identity-row">
        <span class="identity-provider-mark email-mark">＠</span>
        <div class="identity-copy"><strong>邮箱与密码</strong><small>{{ identityDetail(emailIdentity) || user?.email || '当前账户邮箱' }}</small></div>
        <span class="identity-state">主身份</span>
      </article>

      <article v-for="identity in identities.filter((item) => item.provider !== 'email')" :key="identity.id" class="identity-row">
        <span class="identity-provider-mark">{{ providerLabel(identity.provider).slice(0, 1) }}</span>
        <div class="identity-copy"><strong>{{ providerLabel(identity.provider) }}</strong><small>{{ identityDetail(identity) || '第三方账户已验证' }}</small></div>
        <button
          class="identity-unlink"
          type="button"
          :disabled="!canUnlinkSocialIdentity || unlinkingIdentity === identity.id"
          :title="canUnlinkSocialIdentity ? '解除关联' : '至少保留一种已关联的登录身份'"
          @click="unlinkIdentity(identity)"
        >
          <Unlink :size="14" /> {{ unlinkingIdentity === identity.id ? '处理中…' : '解绑' }}
        </button>
      </article>

      <p v-if="identities.length === 0" class="security-empty">未读取到身份记录。请刷新页面；若持续出现，请检查当前登录状态。</p>
    </div>

    <div class="security-section-heading provider-section-heading">
      <div><strong>添加登录方式</strong><small>先登录当前 ALAXEE 账户，再验证第三方账户完成绑定。</small></div>
    </div>
    <div class="provider-options">
      <article v-for="provider in providerOptions" :key="provider.id" class="provider-option">
        <span class="provider-option-mark" :class="`provider-${provider.id.replace('custom:', '')}`">{{ provider.label === '微信' ? '微' : provider.label.slice(0, 1) }}</span>
        <div class="identity-copy"><strong>{{ provider.label }}</strong><small>{{ provider.description }}</small></div>
        <span v-if="providerIsLinked(provider.id)" class="provider-linked">已绑定</span>
        <button v-else class="identity-link" type="button" :disabled="Boolean(linkingProvider)" @click="linkProvider(provider.id)">
          <Link2 :size="14" /> {{ linkingProvider === provider.id ? '跳转中…' : '绑定' }}
        </button>
      </article>
    </div>

    <div class="security-note">
      <strong>首次配置说明</strong>
      <p>绑定功能需要 Supabase Auth 开启手动身份关联。Google 需要配置 OAuth 客户端；QQ 和微信需要在 Supabase 中配置对应的 custom OAuth 提供商。未配置完成前，绑定请求会返回明确错误，不会生成虚假的绑定状态。</p>
      <p>如果某个第三方账户已经属于其他 ALAXEE 账户，系统会拒绝直接关联；不会按邮箱或昵称擅自合并账户。</p>
    </div>

    <div class="password-reset-row">
      <div><strong>登录密码</strong><small>向当前邮箱发送安全的密码重置链接。</small></div>
      <button class="secondary-button" type="button" :disabled="!user?.email || resettingPassword" @click="sendPasswordReset">
        {{ resettingPassword ? '发送中…' : '重置密码' }}
      </button>
    </div>

    <p v-if="statusMessage" class="security-feedback success" role="status">{{ statusMessage }}</p>
    <p v-if="errorMessage" class="security-feedback error" role="alert">{{ errorMessage }}</p>
  </section>
</template>

<style scoped>
.account-security{display:grid;gap:18px}
.security-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.security-heading h2{margin:5px 0 6px;font-size:20px;letter-spacing:-.035em}
.security-heading p,.security-note p{margin:0;color:var(--muted);font-size:12px;line-height:1.7}
.security-heading-icon{flex:none;color:var(--accent)}
.primary-account{display:flex;align-items:center;gap:12px;padding:15px;border:1px solid var(--border);border-radius:14px;background:var(--surface)}
.primary-account-icon,.identity-provider-mark,.provider-option-mark{display:grid;place-items:center;flex:none;width:38px;height:38px;border:1px solid var(--border);border-radius:12px;background:var(--surface-strong);color:var(--text);font-weight:750}
.primary-account-copy,.identity-copy{display:grid;min-width:0;gap:4px;flex:1}
.primary-account-copy strong,.identity-copy strong,.security-section-heading strong,.password-reset-row strong{font-size:13px}
.primary-account-copy span,.identity-copy small,.security-section-heading small,.password-reset-row small{color:var(--muted);font-size:11px;overflow-wrap:anywhere}
.primary-account-state,.identity-state,.provider-linked{display:inline-flex;align-items:center;gap:5px;flex:none;color:var(--muted);font-size:11px}
.primary-account-state.verified{color:var(--accent)}
.security-section-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:2px}
.security-section-heading>div{display:grid;gap:4px}
.security-refresh,.identity-unlink,.identity-link{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:0 10px;border:1px solid var(--border);border-radius:9px;background:var(--surface);color:var(--text);font:inherit;font-size:11px;cursor:pointer}
.security-refresh:disabled,.identity-unlink:disabled,.identity-link:disabled{opacity:.45;cursor:not-allowed}
.identity-list,.provider-options{display:grid;gap:8px}
.identity-row,.provider-option{display:flex;align-items:center;gap:11px;min-width:0;padding:11px 12px;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.identity-provider-mark,.provider-option-mark{width:34px;height:34px;border-radius:10px}
.identity-provider-mark.email-mark{font-size:17px}
.provider-option-mark.provider-google{font-size:16px}
.provider-option-mark.provider-qq{background:rgba(64,145,235,.1);color:#4f9be9}
.provider-option-mark.provider-wechat{background:rgba(34,176,112,.1);color:#39b87e}
.identity-unlink{color:var(--muted)}
.identity-link{border-color:color-mix(in srgb,var(--accent) 40%,var(--border));color:var(--accent)}
.security-empty,.security-loading{padding:12px;color:var(--muted);font-size:12px}
.security-note{display:grid;gap:6px;padding:13px 14px;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.security-note strong{font-size:12px}
.password-reset-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:14px;border-top:1px solid var(--border)}
.password-reset-row>div{display:grid;gap:4px}
.security-feedback{margin:0;padding:10px 12px;border-radius:10px;font-size:12px;line-height:1.6}
.security-feedback.success{background:color-mix(in srgb,#22a06b 10%,transparent);color:var(--text)}
.security-feedback.error{background:color-mix(in srgb,#e05252 10%,transparent);color:var(--text)}
.spinning{animation:security-spin 1s linear infinite}
@keyframes security-spin{to{transform:rotate(360deg)}}
@media(max-width:620px){.primary-account{align-items:flex-start;flex-wrap:wrap}.primary-account-state{margin-left:50px}.password-reset-row{align-items:flex-start;flex-direction:column}.provider-option{flex-wrap:wrap}.provider-option .identity-copy{flex-basis:calc(100% - 55px)}}
@media(prefers-reduced-motion:reduce){.spinning{animation:none}}
</style>
