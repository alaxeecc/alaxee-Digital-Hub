<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, Sparkles } from 'lucide-vue-next'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const route = useRoute()
const router = useRouter()
const isRegister = computed(() => route.path === '/register')
const email = ref('')
const password = ref('')
const displayName = ref('')
const busy = ref(false)
const showPassword = ref(false)
const message = ref('')
const error = ref('')

async function submit() {
  message.value = ''
  error.value = ''
  if (!isSupabaseConfigured) {
    error.value = 'Supabase 环境变量尚未配置。'
    return
  }
  if (!email.value.trim() || password.value.length < 8) {
    error.value = '请输入有效邮箱，密码至少 8 位。'
    return
  }
  busy.value = true
  try {
    if (isRegister.value) {
      const { data, error: authError } = await supabase.auth.signUp({
        email: email.value.trim(),
        password: password.value,
        options: { data: { display_name: displayName.value.trim() || email.value.split('@')[0] } },
      })
      if (authError) throw authError
      if (data.session) await router.push('/workspace')
      else message.value = '账户已创建。请检查邮箱并完成验证，然后返回登录。'
    } else {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: password.value })
      if (authError) throw authError
      const next = typeof route.query.next === 'string' ? route.query.next : '/workspace'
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
  if (!email.value.trim()) {
    error.value = '请先填写邮箱。'
    return
  }
  try {
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: `${location.origin}/login` })
    if (resetError) throw resetError
    message.value = '密码重置邮件已发送，请检查邮箱。'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '无法发送重置邮件。'
  }
}
</script>

<template>
  <section class="auth-layout">
    <div class="auth-card glass-panel">
      <RouterLink to="/" class="back-link"><ArrowLeft :size="15" /> 返回首页</RouterLink>
      <div class="auth-brand"><span class="brand-mark large">A</span><span>ALAXEE START</span></div>
      <div class="auth-heading">
        <Sparkles :size="20" />
        <h1>{{ isRegister ? '创建你的空间' : '欢迎回来' }}</h1>
        <p>{{ isRegister ? '建立一个只属于你的个人工作台。' : '登录后继续使用你的个人工作台。' }}</p>
      </div>
      <form class="form-stack" @submit.prevent="submit">
        <label v-if="isRegister" class="field-label">显示名称
          <input v-model="displayName" class="text-input" autocomplete="nickname" placeholder="你的昵称" maxlength="60" />
        </label>
        <label class="field-label">邮箱
          <span class="input-wrap"><Mail :size="16" /><input v-model="email" class="text-input with-icon" type="email" autocomplete="email" placeholder="you@example.com" required /></span>
        </label>
        <label class="field-label">密码
          <span class="input-wrap"><KeyRound :size="16" /><input v-model="password" class="text-input with-icon" :type="showPassword ? 'text' : 'password'" :autocomplete="isRegister ? 'new-password' : 'current-password'" placeholder="至少 8 位" minlength="8" required /><button class="reveal-button" type="button" @click="showPassword = !showPassword"><EyeOff v-if="showPassword" :size="16" /><Eye v-else :size="16" /></button></span>
        </label>
        <p v-if="error" class="form-error">{{ error }}</p>
        <p v-if="message" class="form-success">{{ message }}</p>
        <button class="primary-button full-width" type="submit" :disabled="busy">{{ busy ? '请稍候…' : (isRegister ? '创建账户' : '登录工作台') }}</button>
      </form>
      <button v-if="!isRegister" class="text-button reset-button" type="button" @click="resetPassword">忘记密码？发送重置邮件</button>
      <div class="auth-switch">
        <template v-if="isRegister">已经有账户？ <RouterLink to="/login">登录</RouterLink></template>
        <template v-else>还没有账户？ <RouterLink to="/register">创建账户</RouterLink></template>
      </div>
      <p class="auth-footnote">你的私人数据由账户权限保护，不会默认展示给访客。</p>
    </div>
  </section>
</template>
