import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { applyPreviewMaterialExperiment } from './lib/material-experiments.mjs'
import './styles/main.css'
import './styles/layout-system.css'
import './styles/visual-materials.css'

applyPreviewMaterialExperiment(window.location, document.documentElement)

createApp(App).use(router).mount('#app')
