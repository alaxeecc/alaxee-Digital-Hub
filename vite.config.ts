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
  // 预览沙箱会把 dev server 代理到 *.e2b.app 域名下，需要在开发模式下放行。
  // 生产构建（Cloudflare Pages）不受影响。
  server: {
    allowedHosts: ['.e2b.app', 'localhost'],
  },
  build: {
    sourcemap: false,
    outDir: 'dist',
    emptyOutDir: true,
  },
})
