import { defineConfig, type Plugin } from 'vite'
import { env } from 'node:process'
import vue from '@vitejs/plugin-vue'

function buildIdentityPlugin(): Plugin {
  const commitSha = env.CF_PAGES_COMMIT_SHA || env.GITHUB_SHA || 'local'

  return {
    name: 'alaxee-build-identity',
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: {
          name: 'alaxee-build-sha',
          content: commitSha,
        },
        injectTo: 'head',
      }]
    },
  }
}

export default defineConfig({
  plugins: [vue(), buildIdentityPlugin()],
  build: {
    sourcemap: false,
    outDir: 'dist',
    emptyOutDir: true,
  },
})
