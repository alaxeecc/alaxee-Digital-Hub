<script setup lang="ts">
import { computed, defineAsyncComponent, defineComponent, h, onErrorCaptured, provide, ref } from 'vue'
import type { WidgetComponentProps, WidgetDefinition } from '../../core/modules/contract'
import { widgetHostContextKey } from '../../core/modules/contract'

const props = withDefaults(defineProps<{
  widget: WidgetDefinition
  instanceId: string
  componentProps?: WidgetComponentProps
}>(), {
  componentProps: () => ({}),
})

provide(widgetHostContextKey, Object.freeze({
  widgetInstanceId: props.instanceId,
  moduleId: props.widget.moduleId,
  widgetId: props.widget.id,
  apiVersion: props.widget.apiVersion,
}))

const renderError = ref(false)

onErrorCaptured((error, _instance, info) => {
  console.error(`[ALAXEE widget:${props.widget.id}] render failed (${info})`, error)
  renderError.value = true
  return false
})

const LoadingState = defineComponent({
  name: 'WidgetLoadingState',
  setup() {
    return () => h('div', {
      class: 'widget-host-loading glass-panel',
      role: 'status',
      'aria-live': 'polite',
    }, [
      h('span', { class: 'widget-host-spinner', 'aria-hidden': 'true' }),
      h('span', '正在加载模块…'),
    ])
  },
})

const ErrorState = defineComponent({
  name: 'WidgetErrorState',
  props: {
    error: { type: Error, required: false },
  },
  setup() {
    return () => h('section', {
      class: 'widget-host-error glass-panel',
      role: 'alert',
    }, [
      h('strong', '模块暂时无法加载'),
      h('p', '其他工作台模块仍可正常使用。可以刷新页面后重试。'),
    ])
  },
})

const AsyncWidget = computed(() => defineAsyncComponent({
  loader: () => props.widget.load(),
  loadingComponent: LoadingState,
  errorComponent: ErrorState,
  delay: 120,
  timeout: 10_000,
  onError(error, retry, fail, attempts) {
    console.error(`[ALAXEE widget:${props.widget.id}] failed to load`, error)
    if (attempts <= 1) retry()
    else fail()
  },
}))
</script>

<template>
  <section
    class="widget-host"
    :data-widget-id="widget.id"
    :data-widget-instance="instanceId"
    :aria-label="widget.title"
  >
    <section v-if="renderError" class="widget-host-error glass-panel" role="alert">
      <strong>模块暂时无法显示</strong>
      <p>该模块遇到了运行错误，其他工作台模块仍可正常使用。可以刷新页面后重试。</p>
    </section>
    <component v-else :is="AsyncWidget" v-bind="componentProps" />
  </section>
</template>

<style>
.widget-host {
  width: 100%;
  min-width: 0;
}

.widget-host-loading,
.widget-host-error {
  display: flex;
  align-items: center;
  gap: 11px;
  min-height: 65px;
  padding: 17px 20px;
  border: 1px solid var(--border);
  border-radius: 17px;
  background:
    linear-gradient(145deg, rgba(255, 255, 255, .065), rgba(255, 255, 255, .018)),
    var(--surface);
  color: var(--muted);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
}

.widget-host-spinner {
  width: 15px;
  height: 15px;
  flex: 0 0 15px;
  border: 2px solid var(--border);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: widget-host-spin .8s linear infinite;
}

.widget-host-error {
  display: block;
  border-color: color-mix(in srgb, var(--danger) 28%, var(--border));
}

.widget-host-error strong {
  color: var(--text);
  font-size: 13px;
}

.widget-host-error p {
  margin: 6px 0 0;
  font-size: 11px;
  line-height: 1.6;
}

.widget-host-error small {
  display: block;
  margin-top: 7px;
  color: var(--faint);
  font-size: 10px;
  overflow-wrap: anywhere;
}

@keyframes widget-host-spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .widget-host-spinner { animation: none; }
}
</style>
