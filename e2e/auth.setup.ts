import { test, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const authFile = path.resolve('playwright/.auth/qa-user.json')

const safeAuthErrorCodes = new Set([
  'invalid_credentials', 'invalid_grant', 'invalid_request',
  'email_not_confirmed', 'user_banned', 'weak_password', 'validation_failed',
  'over_request_rate_limit', 'over_email_send_rate_limit', 'otp_expired',
  'flow_state_expired', 'session_not_found', 'refresh_token_not_found',
])

const safeRequestFailureCodes = new Set([
  'net::ERR_ABORTED', 'net::ERR_BLOCKED_BY_CLIENT', 'net::ERR_CONNECTION_CLOSED',
  'net::ERR_CONNECTION_REFUSED', 'net::ERR_CONNECTION_RESET',
  'net::ERR_INTERNET_DISCONNECTED', 'net::ERR_NAME_NOT_RESOLVED',
  'net::ERR_NETWORK_CHANGED', 'net::ERR_SSL_PROTOCOL_ERROR',
  'net::ERR_TIMED_OUT', 'net::ERR_FAILED',
])

function isAuthTokenEndpoint(url: string): boolean {
  try { return new URL(url).pathname.endsWith('/auth/v1/token') }
  catch { return false }
}

function classifyAuthErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const record = payload as Record<string, unknown>
  const candidate = [record.error_code, record.code, record.error].find(
    (value): value is string => typeof value === 'string',
  )
  if (!candidate) return null
  return safeAuthErrorCodes.has(candidate) ? candidate : 'other'
}

function classifyFormError(message: string): string | null {
  const normalized = message.trim().toLowerCase()
  if (!normalized) return null
  if (normalized.includes('密码至少需要 10 个字符')) return 'password_minimum'
  if (normalized.includes('invalid login credentials') || normalized.includes('invalid_credentials')) return 'invalid_credentials'
  if (normalized.includes('email not confirmed') || normalized.includes('email_not_confirmed')) return 'email_not_confirmed'
  if (normalized.includes('network')) return 'network_error'
  return 'other'
}

function classifyRequestFailure(errorText: string | undefined): string {
  if (!errorText) return 'unknown'
  return safeRequestFailureCodes.has(errorText) ? errorText : 'other'
}

test('sign in with the dedicated QA account', async ({ page }) => {
  const email = process.env.QA_TEST_EMAIL
  const password = process.env.QA_TEST_PASSWORD

  expect(email, 'Set the QA_TEST_EMAIL GitHub Actions secret.').toBeTruthy()
  expect(password, 'Set the QA_TEST_PASSWORD GitHub Actions secret.').toBeTruthy()

  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('邮箱').fill(email!)
  const passwordInput = page.getByLabel('密码')
  await passwordInput.fill(password!)

  let tokenHttpStatus: number | null = null
  let tokenErrorCode: string | null = null
  let tokenResponseSeen = false
  let tokenRequestFailure: string | null = null
  let tokenResponseRead: Promise<void> = Promise.resolve()

  page.on('response', (response) => {
    if (response.request().method() !== 'POST' || !isAuthTokenEndpoint(response.url())) return
    tokenResponseSeen = true
    tokenHttpStatus = response.status()
    tokenErrorCode = response.ok() ? 'none' : 'other'
    if (!response.ok()) {
      // Inspect only allow-listed error identifiers; never log or retain the response body.
      tokenResponseRead = response.json()
        .then((payload: unknown) => { tokenErrorCode = classifyAuthErrorCode(payload) ?? 'other' })
        .catch(() => { tokenErrorCode = 'unavailable' })
    }
  })

  page.on('requestfailed', (request) => {
    if (request.request().method() !== 'POST' || !isAuthTokenEndpoint(request.url())) return
    tokenRequestFailure = classifyRequestFailure(request.failure()?.errorText)
  })

  await page.locator('form.form-stack button[type="submit"]').click()

  try {
    await expect(page).toHaveURL(/\/workspace(?:[?#].*)?$/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { name: '我的工作台' })).toBeVisible()
    await expect(page.locator('.workspace-overview')).toBeVisible()
  } catch (error) {
    await tokenResponseRead

    const formError = page.locator('.form-error').first()
    const formErrorVisible = await formError.isVisible().catch(() => false)
    const formErrorText = formErrorVisible ? (await formError.textContent()) ?? '' : ''
    const submitButton = page.locator('form.form-stack button[type="submit"]')
    const buttonVisible = await submitButton.isVisible().catch(() => false)
    const buttonDisabled = buttonVisible ? await submitButton.isDisabled().catch(() => true) : null
    const buttonLoading = buttonVisible ? (await submitButton.textContent())?.trim() === '请稍候…' : false
    const nativePasswordValidity = await passwordInput.evaluate((element) => {
      const input = element as HTMLInputElement
      return { minLength: input.minLength, tooShort: input.validity.tooShort }
    }).catch(() => ({ minLength: -1, tooShort: false }))

    console.info('[qa-auth-diagnostic]', JSON.stringify({
      formError: { visible: formErrorVisible, category: classifyFormError(formErrorText) },
      submitButton: { visible: buttonVisible, disabled: buttonDisabled, loading: buttonLoading },
      passwordInput: nativePasswordValidity,
      authToken: {
        httpStatus: tokenHttpStatus,
        errorCode: tokenErrorCode ?? (tokenRequestFailure ? 'request_failed' : tokenResponseSeen ? 'unclassified' : 'not_sent'),
      },
      authTokenRequestFailure: tokenRequestFailure,
    }))
    throw error
  }

  await mkdir(path.dirname(authFile), { recursive: true })
  await page.context().storageState({ path: authFile })
})
