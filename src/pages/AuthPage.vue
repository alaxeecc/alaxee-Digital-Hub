<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, Sparkles } from '@lucide/vue'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import AlaxeeLogo from '../components/AlaxeeLogo.vue'
import { isPasswordLengthAllowed, MINIMUM_NEW_PASSWORD_LENGTH, requiresStrongPasswordForMode, type PasswordMode } from '../lib/auth-password-policy.mjs'

const route = useRoute()
const router = useRouter()
const isRegister = computed(() => route.path === '/register')
const isResetPassword = computed(() => route.path === '/reset-password')
const passwordMode = computed<PasswordMode>(() => isResetPassword.value ? 'reset-password' : isRegister.value ? 'register' : 'login')
const requiresStrongPassword = computed(() => requiresStrongPasswordForMode(passwordMode.value))
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const displayName = ref('')
const busy = ref(false)
const showPassword = ref(false)
const message = ref('')
const error = ref('')
const passwordResetComplete = ref(false)

async function submit() {
  message.value = ''
  error.value = ''
  if (!isSupabaseConfigured) {
    error.value = 'Supabase 环境变量尚未配置。'
    return
  }
  if (!isPasswordLengthAllowed(password.value, passwordMode.value)) {
    error.value = `密码至少需要 ${MINIMUM_NEW_PASSWORD_LENGTH} 个字符。`
    return
  }
  if (isResetPassword.value && password.value !== confirmPassword.value) {
    error.value = '两次输入的新密码不一致。'
    return
  }
  if (!isResetPassword.value && !email.value.trim()) {
    error.value = '请输入邮箱地址。'
    return
  }

  busy.value = true
  try {
    if (isResetPassword.value) {
      const { error: updateError } = await supabase.auth.updateUser({ password: password.value })
      if (updateError) throw updateError
      passwordResetComplete.value = true
      message.value = '密码已更新。现在可以使用新密码登录。'
      password.value = ''
      confirmPassword.value = ''
      return
    }

    const normalizedEmail = email.value.trim().toLowerCase()
    if (isRegister.value) {
      const { data, error: authError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: password.value,
        options: {
          emailRedirectTo: `${window.location.origin}/workspace`,
          data: { display_name: displayName.value.trim().slice(0, 60) || normalizedEmail.split('@')[0] },
        },
      })
      if (authError) throw authError
      if (data.session) await router.push('/workspace')
      else message.value = '账户已创建。请检查邮箱并完成验证，然后返回登录。'
    } else {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password: password.value })
      if (authError) throw authError
      const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') && !route.query.next.startsWith('//')
        ? route.query.next
        : '/workspace'
      await router.push(next)
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : '操作失败，请稍后重试。'
  } finally {
    busy.value = false
  }
}

async function resetPassword() {
  error.value = ''
  message.value = ''
  if (!isSupabaseConfigured) { error.value = 'Supabase 环境变量尚未配置。'; return }
  if (!email.value.trim()) { error.value = '请先填写邮箱。'; return }
  busy.value = true
  try {
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.value.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (resetError) throw resetError
    message.value = '密码重置邮件已发送，请检查邮箱。'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '无法发送重置邮件。'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="auth-layout auth-layout-spatial">
    <div class="auth-card auth-card-spatial glass-panel">
      <RouterLink to="/" class="back-link"><ArrowLeft :size="15" /> 返回首页</RouterLink>
      <div class="auth-brand"><AlaxeeLogo size="large" /></div>
      <div class="auth-heading">
        <Sparkles :size="20" />
        <h1>{{ isResetPassword ? '设置新密码' : (isRegister ? '创建你的空间' : '欢迎回来') }}</h1>
        <p>{{ isResetPassword ? '为你的账户设置一个新的登录密码。' : (isRegister ? '建立一个只属于你的个人工作台。' : '登录后继续使用你的个人工作台。') }}</p>
      </div>
      <form v-if="!passwordResetComplete" class="form-stack" @submit.prevent="submit">
        <label v-if="isRegister" class="field-label">显示名称
          <input v-model="displayName" class="text-input" autocomplete="nickname" placeholder="你的昵称" maxlength="60" />
        </label>
        <label v-if="!isResetPassword" class="field-label">邮箱
          <span class="input-wrap"><Mail :size="16" /><input v-model="email" class="text-input with-icon" type="email" autocomplete="email" placeholder="you@example.com" required /></span>
        </label>
        <label class="field-label">{{ isResetPassword ? '新密码' : '密码' }}
          <span class="input-wrap"><KeyRound :size="16" /><input v-model="password" class="text-input with-icon" :type="showPassword ? 'text' : 'password'" :autocomplete="isRegister || isResetPassword ? 'new-password' : 'current-password'" :placeholder="requiresStrongPassword ? '至少 10 个字符' : '请输入密码'" :minlength="requiresStrongPassword ? MINIMUM_NEW_PASSWORD_LENGTH : undefined" required /><button class="reveal-button" type="button" @click="showPassword = !showPassword"><EyeOff v-if="showPassword" :size="16" /><Eye v-else :size="16" /></button></span>
        </label>
        <label v-if="isResetPassword" class="field-label">确认新密码
          <input v-model="confirmPassword" class="text-input" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :minlength="MINIMUM_NEW_PASSWORD_LENGTH" required />
        </label>
        <p v-if="error" class="form-error">{{ error }}</p>
        <p v-if="message" class="form-success">{{ message }}</p>
        <button class="primary-button full-width" type="submit" :disabled="busy">{{ busy ? '请稍候…' : (isResetPassword ? '更新密码' : (isRegister ? '创建账户' : '登录工作台')) }}</button>
      </form>
      <button v-if="!isRegister && !isResetPassword" class="text-button reset-button" type="button" :disabled="busy" @click="resetPassword">忘记密码？发送重置邮件</button>
      <RouterLink v-if="passwordResetComplete" to="/login" class="primary-button full-width">返回登录</RouterLink>
      <div class="auth-switch">
        <template v-if="isRegister">已经有账户？ <RouterLink to="/login">登录</RouterLink></template>
        <template v-else-if="isResetPassword">想起密码了？ <RouterLink to="/login">返回登录</RouterLink></template>
        <template v-else>还没有账户？ <RouterLink to="/register">创建账户</RouterLink></template>
      </div>
      <p class="auth-footnote">你的私人数据由数据库行级权限保护，不会默认展示给访客。</p>
    </div>
  </section>
</template>
