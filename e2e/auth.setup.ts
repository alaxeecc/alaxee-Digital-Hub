import { test, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const authFile = path.resolve('playwright/.auth/qa-user.json')

test('sign in with the dedicated QA account', async ({ page }) => {
  const email = process.env.QA_TEST_EMAIL
  const password = process.env.QA_TEST_PASSWORD

  expect(email, 'Set the QA_TEST_EMAIL GitHub Actions secret.').toBeTruthy()
  expect(password, 'Set the QA_TEST_PASSWORD GitHub Actions secret.').toBeTruthy()

  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('邮箱').fill(email!)
  await page.getByLabel('密码').fill(password!)
  await page.getByRole('button', { name: '登录工作台' }).click()

  await expect(page).toHaveURL(/\/workspace(?:[?#].*)?$/, { timeout: 30_000 })
  await expect(page.getByRole('heading', { name: '我的工作台' })).toBeVisible()
  await expect(page.locator('.workspace-overview')).toBeVisible()

  await mkdir(path.dirname(authFile), { recursive: true })
  await page.context().storageState({ path: authFile })
})
