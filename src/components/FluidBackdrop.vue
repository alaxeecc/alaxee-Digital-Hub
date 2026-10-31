<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { FluidMount, FluidParams } from 'fluid-core'

// WebGL stays opt-in for local GPU testing until it is verified across real devices.
// Production previews use the CSS-only Observatory fallback by default.
const WEBGL_BACKDROP_ENABLED = import.meta.env.DEV
  && import.meta.env.VITE_ENABLE_FLUID_BACKDROP === 'true'

const host = ref<HTMLDivElement | null>(null)
let instance: FluidMount | null = null
let observer: MutationObserver | null = null
let reducedMotionQuery: MediaQueryList | null = null
let generation = 0
let unavailable = false

function isActive() {
  const root = document.documentElement
  return WEBGL_BACKDROP_ENABLED
    && root.dataset.visualPreset === 'observatory'
    && root.dataset.wallpaper !== 'true'
}

function getParams(): FluidParams {
  const motion = document.documentElement.dataset.motion
  const reduced = reducedMotionQuery?.matches ?? false
  const isStatic = motion === 'off' || reduced

  return {
    // A custom composition: topographic contour field + fine flow lines +
    // a restrained Chladni interference layer. The palette is original.
    field: 'topo',
    layer: { field: 'flow', blend: 'screen', mix: 0.24 },
    layer2: { field: 'chladni', blend: 'screen', mix: 0.10 },
    colors: ['#050d17', '#10283d', '#286071', '#d8b77b'],
    material: 'glass',
    lens: 'none',
    speed: isStatic ? 0 : motion === 'subtle' ? 0.085 : 0.19,
    zoom: 1.42,
    warp: 2.7,
    grain: 0.025,
    pixel: 1,
    seed: 27,
    paused: isStatic,
    respectReducedMotion: true,
  }
}

function stop() {
  instance?.destroy()
  instance = null
  if (host.value) host.value.replaceChildren()
}

async function sync() {
  const currentGeneration = ++generation
  if (!isActive()) {
    stop()
    return
  }

  const container = host.value
  if (!container || unavailable) return

  try {
    const fluid = await import('fluid-core')
    if (currentGeneration !== generation || !isActive() || !host.value) return

    const params = getParams()
    if (!instance) {
      instance = fluid.createFluid(container, params)
    } else {
      instance.set(params)
    }

    const shouldPlay = params.speed !== 0 && !(reducedMotionQuery?.matches ?? false)
    if (shouldPlay) instance.play()
    else instance.pause()
  } catch (error) {
    unavailable = true
    container.dataset.webglUnavailable = 'true'
    console.warn('Living Observatory background is unavailable; using its CSS fallback.', error)
    stop()
  }
}

function onReducedMotionChange() {
  void sync()
}

onMounted(() => {
  reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotionQuery.addEventListener('change', onReducedMotionChange)

  observer = new MutationObserver(() => { void sync() })
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-visual-preset', 'data-motion', 'data-wallpaper'],
  })
  void sync()
})

onUnmounted(() => {
  generation += 1
  observer?.disconnect()
  observer = null
  reducedMotionQuery?.removeEventListener('change', onReducedMotionChange)
  reducedMotionQuery = null
  stop()
})
</script>

<template>
  <div ref="host" class="fluid-backdrop-host" aria-hidden="true"></div>
</template>

<style scoped>
.fluid-backdrop-host {
  position: absolute;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.fluid-backdrop-host :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
