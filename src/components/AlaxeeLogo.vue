<script setup lang="ts">
withDefaults(defineProps<{
  size?: 'compact' | 'large'
  markOnly?: boolean
}>(), {
  size: 'compact',
  markOnly: false,
})
</script>

<template>
  <span
    class="alaxee-logo"
    :class="[`alaxee-logo--${size}`, { 'alaxee-logo--mark-only': markOnly }]"
    role="img"
    aria-label="ALAXEE Start"
  >
    <svg class="alaxee-logo__symbol" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="alaxee-xee-gradient" x1="9" y1="9" x2="41" y2="40" gradientUnits="userSpaceOnUse">
          <stop stop-color="#FFD88A" />
          <stop offset=".48" stop-color="#D99CFF" />
          <stop offset="1" stop-color="#69DDF2" />
        </linearGradient>
        <linearGradient id="alaxee-orbit-gradient" x1="7" y1="39" x2="43" y2="13" gradientUnits="userSpaceOnUse">
          <stop stop-color="#8D8CFF" />
          <stop offset=".55" stop-color="#F2BC9B" />
          <stop offset="1" stop-color="#8AE8FF" />
        </linearGradient>
      </defs>
      <path d="M13 12.5 35 35.5M35 12.5 13 35.5" class="alaxee-logo__cross" stroke="url(#alaxee-xee-gradient)" stroke-width="4.25" stroke-linecap="round" />
      <path d="M6.5 35.2c7.1 8.3 29.3 8.3 35.2-18.7" class="alaxee-logo__orbit" stroke="url(#alaxee-orbit-gradient)" stroke-width="1.75" stroke-linecap="round" />
      <path d="M37.2 7.2v6.1m-3.05-3.05h6.1" class="alaxee-logo__flare" stroke="#FFE5B6" stroke-width="1.25" stroke-linecap="round" />
      <circle cx="37.2" cy="10.25" r="1.7" class="alaxee-logo__flare-core" fill="#FFF8E9" />
      <path d="M7.5 13.2c1.4-2 3.2-3.15 5.45-3.7" stroke="#9EDBEF" stroke-opacity=".62" stroke-width="1.25" stroke-linecap="round" />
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

</style>
