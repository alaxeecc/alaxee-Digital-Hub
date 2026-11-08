import { cp, mkdtemp, readFile, rm, appendFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

export const QA_PAGES_PROJECT_NAME = 'alaxee-start-qa'

function fail(message) {
  throw new Error(message)
}

function validProjectName(value) {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

export function verifyQaPagesProject(payload, expectedProjectName = QA_PAGES_PROJECT_NAME) {
  if (!payload || payload.success !== true || !payload.result || typeof payload.result !== 'object') {
    fail('Cloudflare did not confirm the existing QA Pages project. No project will be created automatically.')
  }

  const project = payload.result
  const actualName = project.name || project.project_name
  if (actualName !== expectedProjectName) {
    fail('Cloudflare project identity mismatch. Expected ' + expectedProjectName + '.')
  }
  if (project.production_branch !== 'main') {
    fail('QA Pages project must have production_branch=main; refusing to deploy.')
  }

  const sourceType = project.source?.type ?? null
  if (sourceType !== null && sourceType !== 'direct_upload') {
    fail('QA Pages project is not an isolated Direct Upload project; refusing to deploy.')
  }

  return { projectName: actualName, productionBranch: project.production_branch }
}

export function qaDeploymentBranch(pullRequestNumber) {
  if (!Number.isSafeInteger(pullRequestNumber) || pullRequestNumber < 1) {
    fail('A valid pull request number is required to create the QA preview branch name.')
  }
  return 'qa-pr-' + pullRequestNumber
}

export function resolveQaPreviewDeployment(
  payload,
  { expectedSha, expectedBranch, expectedProjectName = QA_PAGES_PROJECT_NAME },
) {
  if (!/^[0-9a-f]{40}$/.test(expectedSha || '')) {
    fail('Expected deployment SHA must be a full 40-character SHA.')
  }
  if (!/^qa-pr-[1-9][0-9]*$/.test(expectedBranch || '')) {
    fail('QA deployment branch must use the qa-pr-N pattern.')
  }
  if (!payload || payload.success !== true || !Array.isArray(payload.result)) {
    fail('Cloudflare did not return a valid Pages deployment list.')
  }

  const matches = payload.result.filter((deployment) => (
    deployment
    && deployment.project_name === expectedProjectName
    && deployment.environment === 'preview'
    && deployment.is_skipped !== true
    && deployment.deployment_trigger?.metadata?.commit_hash === expectedSha
    && deployment.deployment_trigger?.metadata?.branch === expectedBranch
    && deployment.latest_stage?.status === 'success'
  ))

  if (matches.length === 0) {
    fail(
      'No successful immutable QA Preview matches project ' + expectedProjectName
      + ', branch ' + expectedBranch + ' and full SHA ' + expectedSha + '.',
    )
  }

  matches.sort((left, right) => Date.parse(right.created_on || '') - Date.parse(left.created_on || ''))
  const deployment = matches[0]
  let url
  try {
    url = new URL(deployment.url)
  } catch {
    fail('The matching Cloudflare deployment did not return a valid URL.')
  }

  const expectedHost = new RegExp('^[a-z0-9]{8}\\.' + expectedProjectName + '\\.pages\\.dev$')
  if (
    url.protocol !== 'https:'
    || !expectedHost.test(url.hostname)
    || url.username
    || url.password
    || url.port
    || url.pathname !== '/'
    || url.search
    || url.hash
  ) {
    fail('Cloudflare did not return an immutable deployment URL for the dedicated QA Pages project.')
  }

  return url.origin
}

async function cloudflareGet(pathname) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || ''
  const token = process.env.CLOUDFLARE_QA_PAGES_TOKEN || ''
  if (!/^[a-f0-9]{32}$/i.test(accountId)) fail('Missing or invalid Actions variable CLOUDFLARE_ACCOUNT_ID.')
  if (!token) fail('Missing environment secret CLOUDFLARE_QA_PAGES_TOKEN.')
  const response = await fetch('https://api.cloudflare.com/client/v4' + pathname, {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(20_000),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.success) {
    const detail = Array.isArray(payload?.errors)
      ? payload.errors.map((item) => item.message).filter(Boolean).join('; ')
      : 'HTTP ' + response.status
    fail('Cloudflare API request failed: ' + detail)
  }
  return payload
}

function runWranglerDeploy(distDirectory, { projectName, branch, sha }) {
  const args = [
    '--yes',
    'wrangler@4.158.0',
    'pages',
    'deploy',
    distDirectory,
    '--project-name',
    projectName,
    '--branch',
    branch,
    '--commit-hash',
    sha,
  ]
  const result = spawnSync('npx', args, {
    cwd: path.dirname(distDirectory),
    env: {
      ...process.env,
      CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_QA_PAGES_TOKEN,
    },
    stdio: 'inherit',
    shell: false,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    fail('Wrangler Pages Direct Upload failed with exit code ' + result.status + '.')
  }
}

export async function deployQaPagesPreview({
  distDir = 'dist',
  expectedSha,
  pullRequestNumber,
  projectName = QA_PAGES_PROJECT_NAME,
}) {
  if (!validProjectName(projectName) || projectName !== QA_PAGES_PROJECT_NAME) {
    fail('The QA deployment target must be the fixed project ' + QA_PAGES_PROJECT_NAME + '.')
  }
  if (!/^[0-9a-f]{40}$/.test(expectedSha || '')) {
    fail('Expected deployment SHA must be a full 40-character SHA.')
  }

  const branch = qaDeploymentBranch(pullRequestNumber)
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || ''
  const token = process.env.CLOUDFLARE_QA_PAGES_TOKEN || ''
  if (!/^[a-f0-9]{32}$/i.test(accountId)) fail('Missing or invalid Actions variable CLOUDFLARE_ACCOUNT_ID.')
  if (!token) fail('Missing environment secret CLOUDFLARE_QA_PAGES_TOKEN.')

  const projectPath = '/accounts/' + accountId + '/pages/projects/' + projectName
  const projectPayload = await cloudflareGet(projectPath)
  verifyQaPagesProject(projectPayload, projectName)

  const absoluteDist = path.resolve(distDir)
  const indexHtml = await readFile(path.join(absoluteDist, 'index.html'), 'utf8')
  if (!indexHtml.includes('name="alaxee-build-sha" content="' + expectedSha + '"')) {
    fail('Downloaded QA build artifact does not contain the expected full SHA marker.')
  }

  const temporaryRoot = await mkdtemp(path.join(os.tmpdir(), 'alaxee-start-qa-pages-'))
  const uploadDirectory = path.join(temporaryRoot, 'dist')
  try {
    await cp(absoluteDist, uploadDirectory, { recursive: true })
    // The isolated upload directory contains only static dist assets. The repository's
    // Pages Functions and Analytics credentials are deliberately not included.
    runWranglerDeploy(uploadDirectory, { projectName, branch, sha: expectedSha })

    const query = '?env=preview&page=1&per_page=20'
    const deploymentPayload = await cloudflareGet(projectPath + '/deployments' + query)
    const previewUrl = resolveQaPreviewDeployment(deploymentPayload, {
      expectedSha,
      expectedBranch: branch,
      expectedProjectName: projectName,
    })

    const outputPath = process.env.GITHUB_OUTPUT
    if (outputPath) await appendFile(outputPath, 'preview_url=' + previewUrl + '\n')
    return { previewUrl, branch, sha: expectedSha }
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true })
  }
}

async function main() {
  const result = await deployQaPagesPreview({
    distDir: process.env.QA_BUILD_DIST_DIR || 'dist',
    expectedSha: process.env.EXPECTED_PREVIEW_SHA,
    pullRequestNumber: Number(process.env.PR_NUMBER),
  })
  process.stdout.write(
    'Verified dedicated QA Preview ' + result.previewUrl
    + ' for ' + result.branch + ' at full SHA ' + result.sha + '.\n',
  )
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main().catch((error) => {
    process.stderr.write('::error::' + error.message + '\n')
    process.exitCode = 1
  })
}
