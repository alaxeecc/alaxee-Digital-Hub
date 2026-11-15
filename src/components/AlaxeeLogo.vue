<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { getTimePhase, setMorphProgress } from '../lib/theme'

const props = defineProps<{
  size?: 'compact' | 'large'
  markOnly?: boolean
}>()

// Ordered list of phased forms (blueprint §2.2 / Phase 1 concepts).
const PHASES = ['dawn', 'noon', 'dusk', 'night']
// The currently-relevant form, so the active one stays visible on load.
const PHASE = getTimePhase() as 'dawn' | 'noon' | 'dusk' | 'night'

// Morph targets per time phase. Each form is a distinct SVG on a shared
// 0 0 48 48 grid, making them valid morph crossfade partners.
const FORMS: Record<string, { file: string }> = {
  dawn: { file: '01-lightband-interwoven' },
  noon: { file: '02-particle-convergence' },
  dusk: { file: '04-lightstream-gradient' },
  night: { file: '09-cosmic-dust-x' },
}

// Optional meteor layer, OFF by default. `meteorThreshold` bounds how often
// morph is re-evaluated (blueprint §3.3: avoid overly slow transitions).
const state = reactive({ meteor: false, meteorThreshold: 24000 })

const srcs = reactive<Record<string, string>>({})
let morphProgress = 0

async function loadForm(phase: string): Promise<string | null> {
  const { file } = FORMS[phase]
  const res = await import(`../../docs/brand/logo-concepts/${file}.svg`)
  const text = typeof res.default === 'string' ? res.default : (res as { text?: string }).text ?? ''
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`
}

async function syncForms(): Promise<void> {
  const phase = getTimePhase()
  void phase
  const keys = Object.keys(FORMS)
  await Promise.all(keys.map(async (p) => {
    const src = await loadForm(p)
    srcs[p] = src ?? ''
  }))
  void updateProgress()
}

let lastPhase = getTimePhase()
let lastTs = performance.now()
function updateProgress(): void {
  const phase = getTimePhase()
  if (phase !== lastPhase) {
    const now = performance.now()
    morphProgress = Math.min(1, morphProgress + (now - lastTs) / state.meteorThreshold)
    lastPhase = phase
    lastTs = now
  }
  setMorphProgress(morphProgress)
}

function startMorph(): void {
  lastPhase = getTimePhase()
  lastTs = performance.now()
  void syncForms()
}

const meteor = computed(() => {
  if (!state.meteor) return null
  return { src: srcs['night'] ?? '' }
})

watch(() => getTimePhase(), () => startMorph())
startMorph()
</script>

<template>
  <span
    class="alaxee-logo"
    :class="['alaxee-logo--' + props.size, { 'alaxee-logo--mark-only': props.markOnly }]"
    role="img"
    aria-label="ALAXEE Start"
  >
    <svg
      class="alaxee-logo__symbol"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      :style="{ '--morph-progress': morphProgress }"
    >
      <!-- Four phased forms render independently (blueprint §2.2):
           dawn→lightband, noon→particle-convergence, dusk→lightstream,
           night→cosmic-dust. The active form stays fully visible; the next
           form fades in via --morph-progress as the phase advances. -->
      <img
        v-for="phase in PHASES"
        :key="phase"
        :class="['alaxee-logo__form', 'alaxee-logo__form--' + phase]"
        :src="srcs[phase]"
        :style="{ '--form-opacity': phase === PHASE ? 1 : morphProgress }"
        alt=""
      />
      <!-- Optional meteor layer, OFF by default (blueprint: optional layer). -->
      <img
        v-if="meteor && morphProgress < 1"
        class="alaxee-logo__meteor"
        :src="meteor.src"
        aria-hidden="true"
        alt=""
      />
    </svg>
    <span v-if="!markOnly" class="alaxee-logo__wordmark">
      <span class="alaxee-logo__ala">ALA</span><span class="alaxee-logo__xee">XEE</span>
      <span class="alaxee-logo__start">START</span>
    </span>
  </span>
</template>

<style scoped>
.alaxee-logo {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  color: var(--text);
  line-height: 1;
  white-space: nowrap;
}
.alaxee-logo__symbol {
  display: block;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  overflow: visible;
  filter: drop-shadow(0 5px 12px rgba(120, 133, 231, .24));
}
/* Morph forms: each phased SVG renders on the shared 48×48 grid,
   opacity driven by --form-opacity (active form = 1, next form = morphProgress). */
.alaxee-logo__form {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  opacity: var(--form-opacity, 0);
  transition: opacity 600ms ease;
  will-change: opacity;
}
.alaxee-logo__wordmark {
  display: inline-flex;
  align-items: baseline;
  gap: 0;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 12px;
  letter-spacing: .14em;
  font-weight: 650;
}
.alaxee-logo__ala {
  color: color-mix(in srgb, var(--text) 82%, transparent);
  font-weight: 560;
}
.alaxee-logo__xee {
  margin-left: .015em;
  font-weight: 900;
  letter-spacing: .105em;
  background: linear-gradient(105deg, #F5C47C 0%, #DDA4E9 53%, #75D9F0 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 1px 7px rgba(185, 146, 233, .16));
}
.alaxee-logo__start {
  margin-left: 9px;
  padding-left: 9px;
  border-left: 1px solid var(--border);
  color: var(--muted);
  font-size: 8px;
  font-weight: 650;
  letter-spacing: .24em;
}
.alaxee-logo--large { gap: 12px; }
.alaxee-logo--large .alaxee-logo__symbol { width: 48px; height: 48px; }
.alaxee-logo--large .alaxee-logo__wordmark { font-size: 14px; }
.alaxee-logo--large .alaxee-logo__start { font-size: 9px; margin-left: 11px; padding-left: 11px; }
.alaxee-logo--mark-only .alaxee-logo__symbol { width: 48px; height: 48px; }
@media (max-width: 900px) {
  .alaxee-logo__symbol { width: 34px; height: 34px; }
  .alaxee-logo__wordmark { font-size: 11px; }
  .alaxee-logo__start { margin-left: 7px; padding-left: 7px; font-size: 7px; }
}

.alaxee-logo__orbit {
  stroke-dasharray: 9 4 17 7;
  animation: alaxee-logo-orbit 22s linear infinite;
}
.alaxee-logo__flare,
.alaxee-logo__flare-core {
  transform-box: fill-box;
  transform-origin: center;
  animation: alaxee-logo-flare 4.8s ease-in-out infinite;
}
@keyframes alaxee-logo-orbit {
  to { stroke-dashoffset: -74; }
}
@keyframes alaxee-logo-flare {
  0%, 100% { opacity: .72; transform: scale(.92); }
  50% { opacity: 1; transform: scale(1.16); }
}
@media (prefers-reduced-motion: reduce) {
  .alaxee-logo__orbit,
  .alaxee-logo__flare,
  .alaxee-logo__flare-core { animation: none; }
}
/* Optional meteor layer, OFF by default (blueprint: optional layer). */
.alaxee-logo__meteor {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  opacity: .0;
}
</style>
