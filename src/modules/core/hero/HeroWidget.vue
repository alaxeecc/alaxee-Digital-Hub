<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { resetPointerSurface, updatePointerSurface } from '../../../lib/pointer-surface'
import { getHeroClockDisplay, getDelayUntilNextMinute } from './clock-utils.mjs'

const props = defineProps<{
  isLoggedIn: boolean
  displayName: string
}>()

const now = ref(new Date())
const clockDisplay = computed(() => getHeroClockDisplay(now.value))
let clockTimer: number | undefined

function scheduleClockUpdate() {
  clockTimer = window.setTimeout(() => {
    now.value = new Date()
    scheduleClockUpdate()
  }, getDelayUntilNextMinute())
}

function handleVisibilityChange() {
  if (document.visibilityState !== 'visible') return
  if (clockTimer !== undefined) window.clearTimeout(clockTimer)
  now.value = new Date()
  scheduleClockUpdate()
}

onMounted(() => {
  scheduleClockUpdate()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (clockTimer !== undefined) window.clearTimeout(clockTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <div class="hero-card glass-panel" @pointermove="updatePointerSurface" @pointerleave="resetPointerSurface">
    <span class="hero-pointer-aura" aria-hidden="true"></span>
    <div class="hero-copy">
      <div class="eyebrow"><span class="pulse-dot"></span> {{ props.isLoggedIn ? 'YOUR DAY, IN ONE PLACE' : 'A FRESH START, EVERY DAY' }}</div>
      <h2 class="greeting">{{ props.isLoggedIn ? `欢迎回来，${props.displayName || '朋友'}` : '让今天，从容开始。' }}</h2>
      <p class="greeting-sub">{{ props.isLoggedIn ? '常用入口、今日计划与灵感，都在这里。' : `${clockDisplay.greeting} 把常用入口和今日重点，放在手边。` }}</p>
    </div>
    <div class="hero-time-block">
      <h1 class="clock-display">{{ clockDisplay.timeLabel }}</h1>
      <p class="date-line">{{ clockDisplay.dateLabel }}</p>
    </div>
  </div>
</template>
