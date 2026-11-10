<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import * as theme from '../lib/theme'
import type { TimePhase } from '../lib/theme'
import type { PointerTrailOptions } from '../lib/pointer-trail'
import { ParticleSystem } from '../lib/particle-system'
import { PointerTrail } from '../lib/pointer-trail'

interface EnvironmentProps {
  enabled?: boolean
  timePhase?: TimePhase
}

const props = withDefaults(defineProps<EnvironmentProps>(), {
  enabled: true,
  timePhase: () => theme.getTimePhase(),
})

const canvasRef = ref<HTMLCanvasElement | null>(null)
const pointerTrailRef = ref<PointerTrail | null>(null)
const particleSystemRef = ref<ParticleSystem | null>(null)

// Initialize particle system
onMounted(() => {
  if (!props.enabled || !canvasRef.value) return

  const canvas = canvasRef.value
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight

  const particleOptions: {
    particleCount: number
    backgroundColor: string
    particleColors: string[]
    gravity: number
    friction: number
  } = {
    particleCount: 100,
    backgroundColor: 'transparent',
    particleColors: [],
    gravity: 0,
    friction: 0.98,
  }

  // Update particle colors based on current time phase
  const phaseColors = getPhaseColors(props.timePhase)
  if (phaseColors) {
    particleOptions.particleColors = phaseColors.split(',').map(c => c.trim())
  }

  particleSystemRef.value = new ParticleSystem(canvas, particleOptions)

  // Initialize PointerTrail
  const container = document.body
  const trailOptions: PointerTrailOptions = {
    enabled: true,
    trailColor: phaseColors?.includes('#FFD700') ? 'rgba(255, 215, 0, 0.8)' : 'rgba(173, 255, 47, 0.8)',
    trailWidth: 2,
    particleCount: 30,
    rippleRadius: 50,
  }

  pointerTrailRef.value = new PointerTrail(container, trailOptions)

  // Start particle animation
  if (particleSystemRef.value) {
    particleSystemRef.value.start()
  }

  // Update time phase every 60 seconds
  const intervalId = setInterval(() => {
    const currentPhase = theme.getTimePhase()
    if (currentPhase !== props.timePhase) {
      updateEnvironment(currentPhase)
    }
  }, 60_000)

  // Handle resize
  const resizeObserver = new ResizeObserver(() => {
    if (canvasRef.value && particleSystemRef.value) {
      canvasRef.value.width = window.innerWidth
      canvasRef.value.height = window.innerHeight
      particleSystemRef.value.resize(window.innerWidth, window.innerHeight)
    }
  })
  resizeObserver.observe(document.body)

  onUnmounted(() => {
    clearInterval(intervalId)
    resizeObserver.disconnect()
    if (pointerTrailRef.value) {
      pointerTrailRef.value.destroy()
    }
    if (particleSystemRef.value) {
      particleSystemRef.value.stop()
      particleSystemRef.value.destroy()
    }
  })
})

function getPhaseColors(phase: TimePhase): string | undefined {
  if (phase === 'dawn') return '#FFD700, #FFA500, #FF6347, #FFB6C1, #FFE4B5'
  if (phase === 'noon') return '#FFFFFF, #FFFFE0, #00FFFF, #ADFF2F, #7FFFD4'
  if (phase === 'dusk') return '#4169E1, #8A2BE2, #9370DB, #4B0082, #00008B'
  if (phase === 'night') return '#FFFFE0, #FFFFFF, #E0FFFF, #D3D3D3, #F0F8FF'
  return undefined
}

function updateEnvironment(phase: TimePhase): void {
  theme.setTimePhase(phase)
  if (particleSystemRef.value) {
    const phaseColors = getPhaseColors(phase)?.split(',').map(c => c.trim()) || []
    particleSystemRef.value.spawnParticle(window.innerWidth / 2, window.innerHeight / 2, {
      color: phaseColors[0] ?? '#FFFFFF',
      life: 40,
      decay: 0.8,
    })
  }
}

watch(() => props.timePhase, (newPhase) => {
  if (newPhase) {
    updateEnvironment(newPhase)
  }
})
</script>

<template>
  <canvas
    ref="canvasRef"
    class="alaxee-environment"
    aria-hidden="true"
  />
</template>

<style scoped>
.alaxee-environment {
  position: fixed;
  top: 0;
  left: 0;
  pointer-events: none;
  z-index: 9997;
}
</style>
