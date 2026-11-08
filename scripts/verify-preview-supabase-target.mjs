import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import ts from 'typescript'

const SUPABASE_ORIGIN_PATTERN = /https:\/\/[a-z0-9-]+\.supabase\.co(?=[:/?#"' \x60\s]|$)/gi
const PLACEHOLDER_SUPABASE_ORIGIN = 'https://placeholder.supabase.co'

function readAttribute(tag, name) {
  const pattern = new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"', 'i')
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

export function extractJavaScriptImports(source) {
  const sourceFile = ts.createSourceFile(
    'preview-asset.js',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  )
  if (sourceFile.parseDiagnostics.length > 0) {
    const detail = ts.flattenDiagnosticMessageText(sourceFile.parseDiagnostics[0].messageText, ' ')
    throw new Error('Could not parse Preview JavaScript imports safely: ' + detail)
  }

  const imports = new Set()
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      && node.moduleSpecifier
      && ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      imports.add(node.moduleSpecifier.text)
    }
    if (
      ts.isCallExpression(node)
      && node.expression.kind === ts.SyntaxKind.ImportKeyword
      && node.arguments.length === 1
      && ts.isStringLiteralLike(node.arguments[0])
    ) {
      imports.add(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return [...imports]
}

export function extractSupabaseOrigins(source) {
  return [...new Set(
    [...source.matchAll(SUPABASE_ORIGIN_PATTERN)].map((match) => match[0].toLowerCase()),
  )]
}

export function assertExpectedSupabaseOrigin(origins, expectedProjectRef) {
  if (!/^[a-z0-9]{20}$/.test(expectedProjectRef)) {
    throw new Error('Expected Supabase project ref must be a 20-character project ref.')
  }

  const expectedOrigin = 'https://' + expectedProjectRef + '.supabase.co'
  const normalizedOrigins = origins.map((origin) => {
    try {
      return new URL(origin).origin.toLowerCase()
    } catch {
      return String(origin).toLowerCase()
    }
  })
  const unexpected = normalizedOrigins.filter(
    (origin) => origin !== expectedOrigin && origin !== PLACEHOLDER_SUPABASE_ORIGIN,
  )

  if (!normalizedOrigins.includes(expectedOrigin)) {
    const observed = normalizedOrigins.length > 0 ? normalizedOrigins.join(', ') : '(none found)'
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

function assertPreviewResponseUrl(response, expectedOrigin) {
  if (!response.url) throw new Error('Preview response did not expose its final URL.')
  const actualOrigin = new URL(response.url).origin
  if (actualOrigin !== expectedOrigin) {
    throw new Error('Preview request redirected outside the expected origin: ' + actualOrigin)
  }
}


export function extractMetaContent(html, name) {
  const markerTag = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map((match) => match[0])
    .find((tag) => readAttribute(tag, 'name') === name)
  return markerTag ? readAttribute(markerTag, 'content') : null
}

export function assertExpectedPublishableKey(sources, expectedPublishableKey) {
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(expectedPublishableKey || '')) {
    throw new Error('Expected a modern Supabase Publishable key for Preview verification.')
  }
  const observedKeys = new Set()
  for (const source of sources) {
    for (const match of source.matchAll(/sb_publishable_[A-Za-z0-9_-]+/g)) observedKeys.add(match[0])
  }
  if (!observedKeys.has(expectedPublishableKey)) {
    throw new Error('Built or deployed module graph does not contain the expected Publishable key.')
  }
  if ([...observedKeys].some((key) => key !== expectedPublishableKey)) {
    throw new Error('Built or deployed module graph contains an unexpected Publishable key.')
  }
  return createHash('sha256').update(expectedPublishableKey, 'utf8').digest('hex')
}

export function extractBuildSha(html) {
  const markerTag = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map((match) => match[0])
    .find((tag) => readAttribute(tag, 'name') === 'alaxee-build-sha')
  return markerTag ? readAttribute(markerTag, 'content') : null
}

export function isImmutablePagesPreviewUrl(previewUrl, expectedProjectName = 'alaxee-start') {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(expectedProjectName || '')) return false

  let preview
  try {
    preview = new URL(previewUrl)
  } catch {
    return false
  }

  const hostnamePattern = new RegExp(
    '^[a-z0-9]{8}\\.' + expectedProjectName + '\\.pages\\.dev$',
    'i',
  )

  return (
    preview.protocol === 'https:'
    && hostnamePattern.test(preview.hostname)
    && !preview.username
    && !preview.password
    && !preview.port
    && preview.pathname === '/'
    && !preview.search
    && !preview.hash
  )
}

export function isLocalQaPreviewUrl(previewUrl) {
  let preview
  try {
    preview = new URL(previewUrl)
  } catch {
    return false
  }

  return (
    preview.protocol === 'http:'
    && preview.hostname === '127.0.0.1'
    && preview.port === '4173'
    && !preview.username
    && !preview.password
    && preview.pathname === '/'
    && !preview.search
    && !preview.hash
  )
}

export async function verifyPreviewSupabaseTarget({
  previewUrl,
  expectedSha,
  expectedProjectRef,
  expectedProjectName = 'alaxee-start',
  allowLocalPreview = false,
  expectedPublishableKey,
  requirePreviewDiagnostics = false,
  fetchImpl = fetch,
}) {
  const validPreviewUrl = allowLocalPreview
    ? isLocalQaPreviewUrl(previewUrl)
    : isImmutablePagesPreviewUrl(previewUrl, expectedProjectName)
  if (!validPreviewUrl) {
    throw new Error(
      allowLocalPreview
        ? 'Local QA mode accepts only http://127.0.0.1:4173/.'
        : 'Preview URL must be an immutable HTTPS deployment for the expected Pages project '
          + expectedProjectName + '.',
    )
  }
  if (!/^[0-9a-f]{40}$/.test(expectedSha || '')) {
    throw new Error('Expected Preview commit SHA must be a full 40-character SHA.')
  }

  const preview = new URL(previewUrl)
  const response = await fetchImpl(preview.origin + '/?__qa_commit=' + expectedSha, {
    headers: { 'cache-control': 'no-cache' },
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error('Preview HTML request failed with HTTP ' + response.status + '.')
  assertPreviewResponseUrl(response, preview.origin)

  const html = await response.text()
  const actualSha = extractBuildSha(html)
  if (actualSha !== expectedSha) {
    throw new Error(
      'Preview build marker mismatch: expected ' + expectedSha + '; received ' + (actualSha ?? 'missing') + '.',
    )
  }

  const queue = extractJavaScriptAssets(html)
  if (queue.length === 0) throw new Error('Preview HTML did not reference any JavaScript module assets.')

  const visited = new Set()
  const moduleSources = [html]
  const origins = new Set(extractSupabaseOrigins(html))

  while (queue.length > 0) {
    const specifier = queue.shift()
    const assetUrl = new URL(specifier, preview.origin)
    if (assetUrl.origin !== preview.origin || !/\.m?js$/i.test(assetUrl.pathname)) {
      throw new Error('Preview module escaped the expected origin or is not JavaScript: ' + assetUrl.href)
    }
    if (visited.has(assetUrl.href)) continue
    visited.add(assetUrl.href)

    const assetResponse = await fetchImpl(assetUrl.href, {
      headers: { 'cache-control': 'no-cache' },
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    })
    if (!assetResponse.ok) {
      throw new Error(
        'Preview JavaScript asset failed with HTTP ' + assetResponse.status + ': ' + assetUrl.pathname,
      )
    }
    assertPreviewResponseUrl(assetResponse, preview.origin)

    const source = await assetResponse.text()
    moduleSources.push(source)
    for (const origin of extractSupabaseOrigins(source)) origins.add(origin)
    for (const imported of extractJavaScriptImports(source)) {
      const resolved = new URL(imported, assetUrl)
      if (resolved.origin !== preview.origin || !/\.m?js$/i.test(resolved.pathname)) {
        throw new Error('Preview JavaScript references a non-local module import: ' + imported)
      }
      if (!visited.has(resolved.href)) queue.push(resolved.href)
    }
  }

  const expectedOrigin = assertExpectedSupabaseOrigin([...origins], expectedProjectRef)
  const keyFingerprint = expectedPublishableKey ? assertExpectedPublishableKey(moduleSources, expectedPublishableKey) : null
  if (requirePreviewDiagnostics) {
    const diagnosticStatus = extractMetaContent(html, 'alaxee-supabase-preview-key-status')
    const diagnosticHostname = extractMetaContent(html, 'alaxee-supabase-preview-hostname')
    if (diagnosticStatus !== 'match' || diagnosticHostname !== new URL(expectedOrigin).hostname) {
      throw new Error('Cloudflare Preview Supabase diagnostic metadata does not match the approved project and key.')
    }
  }
  return {
    previewOrigin: preview.origin,
    buildSha: actualSha,
    supabaseOrigin: expectedOrigin,
    javascriptAssetsInspected: visited.size,
    keyFingerprint,
  }
}

async function main() {
  const previewUrl = process.env.PLAYWRIGHT_BASE_URL
  const expectedSha = process.env.EXPECTED_PREVIEW_SHA
  const expectedProjectRef = process.env.QA_EXPECTED_SUPABASE_PROJECT_REF
  const expectedPublishableKey = process.env.QA_SUPABASE_PUBLISHABLE_KEY
  const allowLocalPreview = process.env.QA_ALLOW_LOCAL_PREVIEW === 'true'
  if (!previewUrl || !expectedSha || !expectedProjectRef || !expectedPublishableKey) {
    throw new Error(
      'PLAYWRIGHT_BASE_URL, EXPECTED_PREVIEW_SHA, QA_EXPECTED_SUPABASE_PROJECT_REF and QA_SUPABASE_PUBLISHABLE_KEY are required.',
    )
  }

  const result = await verifyPreviewSupabaseTarget({
    previewUrl,
    expectedSha,
    expectedProjectRef,
    expectedPublishableKey,
    requirePreviewDiagnostics: !allowLocalPreview,
    allowLocalPreview,
  })
  process.stdout.write(
    'Verified Preview ' + result.previewOrigin + ' at ' + result.buildSha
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
