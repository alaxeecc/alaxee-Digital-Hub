import { pathToFileURL } from 'node:url'
import path from 'node:path'

const SUPABASE_HOST_PATTERN = /https:\/\/[a-z0-9-]+\.supabase\.co/gi
const PLACEHOLDER_SUPABASE_ORIGIN = 'https://placeholder.supabase.co'

function readAttribute(tag, name) {
  const pattern = new RegExp("\\b" + name + "\\s*=\\s*\"([^\"]*)\"", "i")
  return tag.match(pattern)?.[1] ?? null
}

export function extractJavaScriptAssets(html) {
  const assets = new Set()
  for (const match of html.matchAll(/<(script|link)\b[^>]*>/gi)) {
    const tag = match[0]
    const kind = match[1].toLowerCase()
    const rel = readAttribute(tag, 'rel')
    const type = readAttribute(tag, 'type')
    const candidate = kind === 'script' && type?.toLowerCase() === 'module'
      ? readAttribute(tag, 'src')
      : kind === 'link' && rel?.toLowerCase() === 'modulepreload'
        ? readAttribute(tag, 'href')
        : null

    if (candidate && /\.m?js(?:\?|$)/i.test(candidate)) assets.add(candidate)
  }
  return [...assets]
}

export function extractRelativeJavaScriptImports(source) {
  const imports = new Set()
  const pattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])([^"']+\.m?js(?:\?[^"']*)?)\1/g

  for (const match of source.matchAll(pattern)) {
    const specifier = match[2]
    if (specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('/')) {
      imports.add(specifier)
    }
  }

  return [...imports]
}

export function extractSupabaseOrigins(source) {
  return [...new Set(
    [...source.matchAll(SUPABASE_HOST_PATTERN)].map((match) => match[0].toLowerCase()),
  )]
}

export function assertExpectedSupabaseOrigin(origins, expectedProjectRef) {
  if (!/^[a-z0-9]{20}$/.test(expectedProjectRef)) {
    throw new Error('Expected Supabase project ref must be a 20-character project ref.')
  }

  const expectedOrigin = 'https://' + expectedProjectRef + '.supabase.co'
  const unexpected = origins.filter(
    (origin) => origin !== expectedOrigin && origin !== PLACEHOLDER_SUPABASE_ORIGIN,
  )

  if (!origins.includes(expectedOrigin)) {
    const observed = origins.length > 0 ? origins.join(', ') : '(none found)'
    throw new Error(
      'Preview bundle does not contain the approved Supabase host: ' + expectedOrigin
      + '. Observed Supabase host(s): ' + observed,
    )
  }
  if (unexpected.length > 0) {
    throw new Error('Preview bundle contains unapproved Supabase host(s): ' + unexpected.join(', '))
  }

  return expectedOrigin
}

export async function verifyPreviewSupabaseTarget({
  previewUrl,
  expectedSha,
  expectedProjectRef,
  fetchImpl = fetch,
}) {
  const preview = new URL(previewUrl)
  if (
    preview.protocol !== 'https:'
    || !preview.hostname.endsWith('.alaxee-start.pages.dev')
  ) {
    throw new Error('Preview URL must be an HTTPS alaxee-start.pages.dev deployment.')
  }
  if (!/^[0-9a-f]{40}$/.test(expectedSha)) {
    throw new Error('Expected Preview commit SHA must be a full 40-character SHA.')
  }

  const response = await fetchImpl(preview.origin + '/?__qa_commit=' + expectedSha, {
    headers: { 'cache-control': 'no-cache' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error('Preview HTML request failed with HTTP ' + response.status + '.')

  const html = await response.text()
  const markerTag = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map((match) => match[0])
    .find((tag) => readAttribute(tag, 'name') === 'alaxee-build-sha')
  const actualSha = markerTag ? readAttribute(markerTag, 'content') : null
  if (actualSha !== expectedSha) {
    throw new Error(
      'Preview build marker mismatch: expected ' + expectedSha + '; received ' + (actualSha ?? 'missing') + '.',
    )
  }

  const queue = extractJavaScriptAssets(html)
  if (queue.length === 0) throw new Error('Preview HTML did not reference any JavaScript module assets.')

  const visited = new Set()
  const origins = new Set(extractSupabaseOrigins(html))

  while (queue.length > 0) {
    const specifier = queue.shift()
    const assetUrl = new URL(specifier, preview.origin)
    if (assetUrl.origin !== preview.origin || !/\.m?js$/i.test(assetUrl.pathname)) {
      throw new Error('Preview module escaped the immutable deployment origin: ' + assetUrl.origin)
    }
    if (visited.has(assetUrl.href)) continue
    visited.add(assetUrl.href)

    const assetResponse = await fetchImpl(assetUrl.href, {
      headers: { 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(20_000),
    })
    if (!assetResponse.ok) {
      throw new Error(
        'Preview JavaScript asset failed with HTTP ' + assetResponse.status + ': ' + assetUrl.pathname,
      )
    }

    const source = await assetResponse.text()
    for (const origin of extractSupabaseOrigins(source)) origins.add(origin)
    for (const imported of extractRelativeJavaScriptImports(source)) {
      const resolved = new URL(imported, assetUrl)
      if (resolved.origin !== preview.origin) {
        throw new Error('Preview module import escaped the immutable deployment origin: ' + resolved.origin)
      }
      if (!visited.has(resolved.href)) queue.push(resolved.href)
    }
  }

  const expectedOrigin = assertExpectedSupabaseOrigin([...origins], expectedProjectRef)
  return {
    previewOrigin: preview.origin,
    buildSha: actualSha,
    supabaseOrigin: expectedOrigin,
    javascriptAssetsInspected: visited.size,
  }
}

async function main() {
  const previewUrl = process.env.PLAYWRIGHT_BASE_URL
  const expectedSha = process.env.EXPECTED_PREVIEW_SHA
  const expectedProjectRef = process.env.QA_EXPECTED_SUPABASE_PROJECT_REF

  if (!previewUrl || !expectedSha || !expectedProjectRef) {
    throw new Error(
      'PLAYWRIGHT_BASE_URL, EXPECTED_PREVIEW_SHA and QA_EXPECTED_SUPABASE_PROJECT_REF are required.',
    )
  }

  const result = await verifyPreviewSupabaseTarget({ previewUrl, expectedSha, expectedProjectRef })
  process.stdout.write(
    'Verified immutable Preview ' + result.previewOrigin + ' at ' + result.buildSha
    + '; Supabase host ' + result.supabaseOrigin
    + '; inspected ' + result.javascriptAssetsInspected + ' JavaScript asset(s).\n',
  )
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main().catch((error) => {
    process.stderr.write('::error::' + error.message + '\n')
    process.exitCode = 1
  })
}
