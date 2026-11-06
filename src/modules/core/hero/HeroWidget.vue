import { resetPointerSurface, updatePointerSurface } from '../../../lib/pointer-surface'
<script setup lang="ts">
defineProps<{
  timeLabel: string
  dateLabel: string
  isLoggedIn: boolean
  displayName: string
  greeting: string
}>()
</script>

<template>
  <div class="hero-card glass-panel" @pointermove="updatePointerSurface" @pointerleave="resetPointerSurface">
    <span class="hero-pointer-aura" aria-hidden="true"></span>
    <div class="hero-copy">
      <div class="eyebrow"><span class="pulse-dot"></span> ALAXEE START</div>
      <h2 class="greeting">{{ isLoggedIn ? `欢迎回来，${displayName || '朋友'}` : '欢迎来到 Alaxee Start' }}</h2>
      <p class="greeting-sub">{{ isLoggedIn ? '你的空间已经准备好了。' : greeting }}</p>
    </div>
    <div class="hero-time-block">
      <h1 class="clock-display">{{ timeLabel }}</h1>
      <p class="date-line">{{ dateLabel }}</p>
    </div>
  </div>
</template>
