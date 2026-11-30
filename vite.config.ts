import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { getPreviewSupabaseDiagnostics } from './scripts/preview-supabase-diagnostics.mjs'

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

function previewSupabaseDiagnosticsPlugin(): Plugin {
  return {
    name: 'alaxee-preview-supabase-diagnostics',
    transformIndexHtml() {
      const diagnostics = getPreviewSupabaseDiagnostics(buildEnvironment)
      if (!diagnostics) return []

      return [
        {
          tag: 'meta',
          attrs: {
            name: 'alaxee-supabase-preview-key-status',
            content: diagnostics.keyStatus,
          },
          injectTo: 'head',
        },
        {
          tag: 'meta',
          attrs: {
            name: 'alaxee-supabase-preview-hostname',
            content: diagnostics.hostname,
          },
          injectTo: 'head',
        },
      ]
    },
  }
}

export default defineConfig({
  plugins: [vue(), buildIdentityPlugin(), previewSupabaseDiagnosticsPlugin()],
  build: {
    sourcemap: false,
    outDir: 'dist',
    emptyOutDir: true,
  },
})
