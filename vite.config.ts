import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import {
  getPreviewSupabaseBuildOverrides,
  getPreviewSupabaseDiagnostics,
} from './scripts/preview-supabase-diagnostics.mjs'

const buildEnvironment = (globalThis as unknown as {
  process?: { env?: Record<string, string | undefined> }
}).process?.env ?? {}

const previewSupabaseOverrides = getPreviewSupabaseBuildOverrides(buildEnvironment)
const diagnosticBuildEnvironment = previewSupabaseOverrides
  ? { ...buildEnvironment, ...previewSupabaseOverrides }
  : buildEnvironment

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
      const diagnostics = getPreviewSupabaseDiagnostics(diagnosticBuildEnvironment)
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
  ...(previewSupabaseOverrides ? {
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(previewSupabaseOverrides.VITE_SUPABASE_URL),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
        previewSupabaseOverrides.VITE_SUPABASE_PUBLISHABLE_KEY,
      ),
    },
  } : {}),
  build: {
    sourcemap: false,
    outDir: 'dist',
    emptyOutDir: true,
  },
})
