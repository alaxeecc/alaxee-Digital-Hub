import assert from 'node:assert/strict'
import test from 'node:test'

import {
  QA_PAGES_PROJECT_NAME,
  qaDeploymentBranch,
  resolveQaPreviewDeployment,
  verifyQaPagesProject,
} from '../scripts/qa-pages-deployment.mjs'

const sha = 'c'.repeat(40)
const branch = 'qa-pr-23'
const url = 'https://a1b2c3d4.alaxee-start-qa.pages.dev'

function projectPayload(overrides = {}) {
  return {
    success: true,
    result: {
      name: QA_PAGES_PROJECT_NAME,
      production_branch: 'main',
      source: null,
      ...overrides,
    },
  }
}

function deployment(overrides = {}) {
  return {
    project_name: QA_PAGES_PROJECT_NAME,
    environment: 'preview',
    is_skipped: false,
    deployment_trigger: {
      metadata: { commit_hash: sha, branch },
    },
    latest_stage: { status: 'success' },
    created_on: '2026-11-08T10:00:00.000Z',
    url,
    ...overrides,
  }
}

test('accepts only the existing dedicated Direct Upload project with main as production branch', () => {
  assert.deepEqual(verifyQaPagesProject(projectPayload()), {
    projectName: QA_PAGES_PROJECT_NAME,
    productionBranch: 'main',
  })
})

test('rejects a missing project instead of creating it', () => {
  assert.throws(
    () => verifyQaPagesProject({ success: false, result: null }),
    /No project will be created automatically/,
  )
})

test('rejects a Git-integrated project', () => {
  assert.throws(
    () => verifyQaPagesProject(projectPayload({ source: { type: 'github' } })),
    /not an isolated Direct Upload project/,
  )
})

test('rejects a QA project whose production branch is not main', () => {
  assert.throws(
    () => verifyQaPagesProject(projectPayload({ production_branch: 'qa' })),
    /production_branch=main/,
  )
})

test('derives a fixed non-main Cloudflare branch from the PR number', () => {
  assert.equal(qaDeploymentBranch(23), 'qa-pr-23')
  assert.throws(() => qaDeploymentBranch(0), /pull request number/)
})

test('resolves only a successful preview with the exact project, branch and full SHA', () => {
  assert.equal(
    resolveQaPreviewDeployment({
      success: true,
      result: [deployment()],
    }, {
      expectedSha: sha,
      expectedBranch: branch,
      expectedProjectName: QA_PAGES_PROJECT_NAME,
    }),
    new URL(url).origin,
  )
})

test('ignores deployments with a mismatched SHA, branch, environment or failed stage', () => {
  const mismatches = [
    deployment({ deployment_trigger: { metadata: { commit_hash: 'd'.repeat(40), branch } } }),
    deployment({ deployment_trigger: { metadata: { commit_hash: sha, branch: 'main' } } }),
    deployment({ environment: 'production' }),
    deployment({ latest_stage: { status: 'failure' } }),
    deployment({ is_skipped: true }),
    deployment({ project_name: 'alaxee-start' }),
  ]
  for (const candidate of mismatches) {
    assert.throws(
      () => resolveQaPreviewDeployment({ success: true, result: [candidate] }, {
        expectedSha: sha,
        expectedBranch: branch,
      }),
      /No successful immutable QA Preview/,
    )
  }
})

test('rejects a branch alias instead of an immutable deployment URL', () => {
  assert.throws(
    () => resolveQaPreviewDeployment({
      success: true,
      result: [deployment({ url: 'https://qa-pr-23.alaxee-start-qa.pages.dev' })],
    }, {
      expectedSha: sha,
      expectedBranch: branch,
    }),
    /immutable deployment URL/,
  )
})

test('rejects a production deployment and non-SHA input', () => {
  assert.throws(
    () => resolveQaPreviewDeployment({
      success: true,
      result: [deployment()],
    }, {
      expectedSha: 'not-a-sha',
      expectedBranch: branch,
    }),
    /full 40-character SHA/,
  )
})
