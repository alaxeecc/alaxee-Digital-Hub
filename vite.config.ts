import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

const buildEnvironment = (globalThis as unknown as {
  process?: { env?: Record<string, string | undefined> }
}).process?.env ?? {}

function buildIdentityPlugin(): Plugin {
  const commitSha = buildEnvironment.CF_PAGES_COMMIT_SHA || buildEnvironment.GITHUB_SHA || 'local'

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
