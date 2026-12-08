<script setup lang="ts">
/**
 * ALAXEE 品牌标识。
 *
 * 视觉资产来自 `alaxee-kit`（vendored 到 public/kit/）：
 *   - 应用图标：四时段 SVG（夜/破晓/晨曦/白昼），由 alaxee-ui.js 按时段自动换
 *   - 字标：用宋体（--ax-serif）排 "ALAXEE"，XEE 用曦光渐变强调
 *
 * 之前的实现是自绘的 X 形渐变 SVG + 已废弃的 "START" 后缀，
 * 与 alaxee-kit 的品牌体系（棱镜四角星 + 玫瑰/蜜桃/晨金）完全不是一个系统，
 * 已于 2026-12-08 阶段 1 整体替换。
 *
 * 组件 API 保持不变（size / markOnly），因此调用方无需改动。
 */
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
    aria-label="ALAXEE"
  >
    <!-- 图标：alaxee-ui.js 会按当前时段替换 src（见 data-ax-icon）。
         减少动态效果时自动换成 static/ 里的静止版本。 -->
    <img
      class="alaxee-logo__symbol"
      src="/kit/brand/icons/animated/icon-day.svg"
      data-ax-icon="/kit/brand/icons/animated/"
      data-ax-icon-static="/kit/brand/icons/static/"
      alt=""
      aria-hidden="true"
      decoding="async"
    />
    <span v-if="!markOnly" class="alaxee-logo__wordmark">
      <span class="alaxee-logo__ala">ALA</span><span class="alaxee-logo__xee">XEE</span>
    </span>
  </span>
</template>

<style scoped>
.alaxee-logo {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  color: var(--ax-ink, var(--text));
  line-height: 1;
  white-space: nowrap;
}

.alaxee-logo__symbol {
  display: block;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  overflow: visible;
  border-radius: var(--ax-r-icon, 22.86%);
  filter: drop-shadow(0 4px 12px rgba(217, 101, 156, .22));
}

.alaxee-logo__wordmark {
  display: inline-flex;
  align-items: baseline;
  font-family: var(--ax-serif, "Noto Serif SC", "Songti SC", serif);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: .16em;
}

/* 「AL」必须取**当前主题的墨色**才会深底深字。
   --ax-ink 由 tokens.css 的四套预设分别定义；父级若还是旧深色主题，
   --ax-ink 会停留在某套浅色预设的 #33232C 上，在深底上等于隐形。
   所以这里显式再做一次四预设兜底，避免受引入顺序影响。 */
.alaxee-logo__ala {
  color: var(--ax-ink, #33232C);
  opacity: .88;
}

:root[data-ax-theme="dusk"] .alaxee-logo__ala,
:root[data-ax-theme="glass"] .alaxee-logo__ala { color: #F3E8EE; }

:root[data-ax-theme="alaxee"] .alaxee-logo__ala { color: #F6F4FF; }

.alaxee-logo__xee {
  margin-left: .02em;
  letter-spacing: .1em;
  background: var(--ax-grad-dawn, linear-gradient(135deg, #D9659C 0%, #EE8FB0 48%, #FFC9A4 100%));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.alaxee-logo--large { gap: 12px; }
.alaxee-logo--large .alaxee-logo__symbol { width: 48px; height: 48px; }
.alaxee-logo--large .alaxee-logo__wordmark { font-size: 22px; }
.alaxee-logo--mark-only .alaxee-logo__symbol { width: 48px; height: 48px; }

@media (max-width: 900px) {
  .alaxee-logo__symbol { width: 30px; height: 30px; }
  .alaxee-logo__wordmark { font-size: 15px; }
}

@media (prefers-reduced-motion: reduce) {
  .alaxee-logo__symbol { filter: none; }
}
</style>
