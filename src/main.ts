import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './styles/main.css'
import './styles/layout-system.css'

createApp(App).use(router).mount('#app')
