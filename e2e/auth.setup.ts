import { test, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const authFile = path.resolve('playwright/.auth/qa-user.json')

test('sign in with the dedicated QA account', async ({ page }) => {
  const email = process.env.QA_TEST_EMAIL
  const password = process.env.QA_TEST_PASSWORD

  expect(email, 'Set the QA_TEST_EMAIL GitHub Actions secret.').toBeTruthy()
  expect(password, 'Set the QA_TEST_PASSWORD GitHub Actions secret.').toBeTruthy()

  const authRequestFailures: Array<{ hostname: string; path: string; errorText: string }> = []
  page.on('requestfailed', (request) => {
    try {
      const requestUrl = new URL(request.url())
      if (
        request.method() === 'POST'
        && requestUrl.pathname.endsWith('/auth/v1/token')
        && requestUrl.searchParams.get('grant_type') === 'password'
      ) {
        authRequestFailures.push({
          hostname: requestUrl.hostname,
          path: requestUrl.pathname,
          errorText: (request.failure()?.errorText ?? 'unknown').slice(0, 120),
        })
      }
    } catch {
      // Ignore non-URL request failures; never log request bodies or credentials.
    }
  })

  const authResponsePromise = page.waitForResponse((response) => {
    const requestUrl = new URL(response.url())
    return response.request().method() === 'POST'
      && requestUrl.pathname.endsWith('/auth/v1/token')
      && requestUrl.searchParams.get('grant_type') === 'password'
  }, { timeout: 15_000 }).catch(() => null)

  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('邮箱').fill(email!)
  await page.getByLabel('密码').fill(password!)
  await page.getByRole('button', { name: '登录工作台' }).click()

  const authResponse = await authResponsePromise
  let authErrorCode: string | null = null
  if (authResponse && !authResponse.ok()) {
    const payload: unknown = await authResponse.json().catch(() => null)
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const body = payload as Record<string, unknown>
      const candidate = body.error_code ?? body.code ?? body.error
      if (typeof candidate === 'string') {
        authErrorCode = candidate.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || null
      }
    }
  }

  try {
    await expect(page).toHaveURL(/\/workspace(?:[?#].*)?$/, { timeout: 30_000 })
  } catch (assertionError) {
    const visibleError = (await page.locator('.form-error').textContent().catch(() => ''))?.trim() ?? ''
    const sanitizedFormError = visibleError
      .replaceAll(email!, '[email]')
      .replaceAll(password!, '[redacted]')
      .slice(0, 180)
    const loginButtonDisabled = await page.getByRole('button', { name: '登录工作台' }).isDisabled().catch(() => null)
    const emailInputValid = await page.getByLabel('邮箱')
      .evaluate((element) => (element as HTMLInputElement).validity.valid)
      .catch(() => null)

    console.log('[qa-auth-diagnostics]', JSON.stringify({
      finalPath: new URL(page.url()).pathname,
      emailInputValid,
      passwordProvided: Boolean(password),
      loginButtonDisabled,
      formError: sanitizedFormError || null,
      authHttpStatus: authResponse?.status() ?? null,
      authErrorCode,
      authRequestFailures,
    }))
    throw assertionError
  }

  await expect(page.getByRole('heading', { name: '我的工作台' })).toBeVisible()
  await expect(page.locator('.workspace-overview')).toBeVisible()

  await mkdir(path.dirname(authFile), { recursive: true })
  await page.context().storageState({ path: authFile })
})
