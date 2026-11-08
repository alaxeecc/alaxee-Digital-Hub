import { realpath, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import {
  assertExpectedPublishableKey,
  assertExpectedSupabaseOrigin,
  extractBuildSha,
  extractJavaScriptAssets,
  extractJavaScriptImports,
  extractSupabaseOrigins,
} from './verify-preview-supabase-target.mjs'

const BUILD_ORIGIN = 'https://alaxee-build.invalid'

function resolveLocalModule(root, specifier, importerUrl = BUILD_ORIGIN + '/') {
  let url
  try {
    url = new URL(specifier, importerUrl)
  } catch {
    throw new Error('Built JavaScript contains an invalid module URL: ' + specifier)
  }

  if (url.origin !== BUILD_ORIGIN || !/\.m?js$/i.test(url.pathname)) {
    throw new Error('Built JavaScript references a non-local module: ' + specifier)
  }

  let decodedPath
  try {
    decodedPath = decodeURIComponent(url.pathname)
  } catch {
    throw new Error('Built JavaScript references a malformed asset path: ' + specifier)
  }

  const absolutePath = path.resolve(root, '.' + decodedPath)
  const relativePath = path.relative(root, absolutePath)
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error('Built JavaScript asset escapes the dist directory: ' + specifier)
  }

  return { url, absolutePath }
}

export async function verifyBuiltSupabaseTarget({
  distDir = 'dist',
  expectedSha,
  expectedProjectRef,
  expectedPublishableKey,
}) {
  if (!/^[0-9a-f]{40}$/.test(expectedSha || '')) {
    throw new Error('Expected build commit SHA must be a full 40-character SHA.')
  }

  const root = await realpath(path.resolve(distDir))
  const html = await readFile(path.join(root, 'index.html'), 'utf8')
  const actualSha = extractBuildSha(html)
  if (actualSha !== expectedSha) {
    throw new Error(
      'Built QA SHA marker mismatch: expected ' + expectedSha + '; received ' + (actualSha || 'missing') + '.',
    )
  }

  const moduleSources = [html]
  const origins = new Set(extractSupabaseOrigins(html))
  const queue = extractJavaScriptAssets(html).map((specifier) => ({
    specifier,
    importerUrl: BUILD_ORIGIN + '/',
  }))
  if (queue.length === 0) {
    throw new Error('Built dist/index.html does not reference any JavaScript module assets.')
  }

  const visited = new Set()
  while (queue.length > 0) {
    const { specifier, importerUrl } = queue.shift()
    const { url, absolutePath } = resolveLocalModule(root, specifier, importerUrl)
    if (visited.has(url.href)) continue
    visited.add(url.href)

    const realAssetPath = await realpath(absolutePath)
    const relativeRealPath = path.relative(root, realAssetPath)
    if (relativeRealPath.startsWith('..') || path.isAbsolute(relativeRealPath)) {
      throw new Error('Built JavaScript asset resolves outside the dist directory: ' + specifier)
    }

    const source = await readFile(realAssetPath, 'utf8')
    moduleSources.push(source)
    for (const origin of extractSupabaseOrigins(source)) origins.add(origin)
    for (const imported of extractJavaScriptImports(source)) {
      queue.push({ specifier: imported, importerUrl: url.href })
    }
  }

  const supabaseOrigin = assertExpectedSupabaseOrigin([...origins], expectedProjectRef)
  const keyFingerprint = expectedPublishableKey ? assertExpectedPublishableKey(moduleSources, expectedPublishableKey) : null
  return {
    buildSha: actualSha,
    supabaseOrigin,
    javascriptAssetsInspected: visited.size,
    keyFingerprint,
  }
}

async function main() {
  const expectedSha = process.env.EXPECTED_PREVIEW_SHA
  const expectedProjectRef = process.env.QA_EXPECTED_SUPABASE_PROJECT_REF
  const expectedPublishableKey = process.env.QA_SUPABASE_PUBLISHABLE_KEY
  const distDir = process.env.QA_BUILD_DIST_DIR || 'dist'
  if (!expectedSha || !expectedProjectRef || !expectedPublishableKey) {
    throw new Error('EXPECTED_PREVIEW_SHA and QA_EXPECTED_SUPABASE_PROJECT_REF are required.')
  }

  const result = await verifyBuiltSupabaseTarget({ distDir, expectedSha, expectedProjectRef, expectedPublishableKey })
  process.stdout.write(
    'Verified built QA assets at ' + result.buildSha
    + '; Supabase host ' + result.supabaseOrigin
    + '; inspected ' + result.javascriptAssetsInspected + ' JavaScript asset(s).\n',
  )
  if (result.keyFingerprint) {
    process.stdout.write('Publishable key SHA-256: ' + result.keyFingerprint + '.\n')
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main().catch((error) => {
    process.stderr.write('::error::' + error.message + '\n')
    process.exitCode = 1
  })
}
