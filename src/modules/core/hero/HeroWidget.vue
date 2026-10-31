<script setup lang="ts">
import { Sparkles } from '@lucide/vue'

defineProps<{
  timeLabel: string
  dateLabel: string
  isLoggedIn: boolean
  displayName: string
  greeting: string
}>()
</script>

<template>
  <div class="hero-row hero-card glass-panel">
    <div class="hero-copy">
      <div class="eyebrow"><span class="pulse-dot"></span> ALAXEE START</div>
      <h1 class="clock-display">{{ timeLabel }}</h1>
      <p class="date-line">{{ dateLabel }}</p>
      <h2 class="greeting">{{ isLoggedIn ? `欢迎回来，${displayName || '朋友'}` : '欢迎来到 Alaxee Start' }}</h2>
      <p class="greeting-sub">{{ isLoggedIn ? '你的空间已经准备好了。' : greeting }}</p>
    </div>
    <div class="hero-aside">
      <span class="hero-aside-label">TODAY</span>
      <Sparkles :size="21" />
      <span>{{ isLoggedIn ? 'Make it yours.' : 'Your space, your way.' }}</span>
    </div>
  </div>
</template>
