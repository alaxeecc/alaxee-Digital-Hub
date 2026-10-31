import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { useAuth } from './stores/auth'
import './styles/main.css'
import './styles/layout-system.css'

async function bootstrap() {
  await useAuth().initialize()
  createApp(App).use(router).mount('#app')
}

bootstrap().catch((error: unknown) => {
  console.error('Alaxee Start bootstrap failed:', error)
  createApp(App).use(router).mount('#app')
})
