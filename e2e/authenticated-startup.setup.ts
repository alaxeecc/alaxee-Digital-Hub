import { test, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const authFile = path.resolve('playwright/.auth/qa-startup-user.json')

test('authenticate only against the explicitly approved isolated Supabase project', async ({ page }) => {
  const email = process.env.QA_TEST_EMAIL
  const password = process.env.QA_TEST_PASSWORD
  const expectedProjectRef = process.env.QA_EXPECTED_SUPABASE_PROJECT_REF

  expect(email, 'Set QA_TEST_EMAIL to the dedicated test-only account.').toBeTruthy()
  expect(password, 'Set QA_TEST_PASSWORD to the dedicated test-only account password.').toBeTruthy()
  expect(process.env.PLAYWRIGHT_BASE_URL, 'Use the immutable eight-hex Cloudflare Preview URL, never the branch alias or Production.').toMatch(/^https:\/\/[a-f0-9]{8}\\.alaxee-start\\.pages\\.dev$/)
  expect(
    expectedProjectRef,
    'Set QA_EXPECTED_SUPABASE_PROJECT_REF to the verified isolated QA Supabase project ref. Login is blocked without it.',
  ).toMatch(/^[a-z0-9]{20}$/)

  let observedProjectRef: string | null = null
  let rejectedProjectRef: string | null = null

  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const isSupabaseApi = /^\/(auth|rest|storage)\/v1\//.test(url.pathname)
    if (isSupabaseApi) {
      const projectRef = url.hostname.endsWith('.supabase.co')
        ? url.hostname.slice(0, -'.supabase.co'.length)
        : 'non-standard-host'
      observedProjectRef = projectRef
      if (projectRef !== expectedProjectRef) {
        rejectedProjectRef = projectRef
        await route.abort()
        return
      }
    }
    await route.continue()
  })

  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('邮箱').fill(email!)
  await page.getByLabel('密码').fill(password!)
  await page.getByRole('button', { name: '登录工作台' }).click()

  expect(
    rejectedProjectRef,
    'Authentication was blocked because Preview targets a different Supabase project. No credentials were sent to that host.',
  ).toBeNull()
  expect(
    observedProjectRef,
    'Could not verify the Supabase project host from the authentication request.',
  ).toBe(expectedProjectRef)

  await expect(page).toHaveURL(/\/workspace(?:[?#].*)?$/, { timeout: 30_000 })
  await expect(page.getByRole('heading', { name: '我的工作台' })).toBeVisible()

  await mkdir(path.dirname(authFile), { recursive: true })
  await page.context().storageState({ path: authFile })
})
