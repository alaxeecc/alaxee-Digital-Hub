import { test, expect } from '@playwright/test'

test('private routes redirect visitors without a session to login', async ({ page }) => {
  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/login\?/)
  await expect(page.getByRole('heading', { name: '欢迎回来' })).toBeVisible()
  await expect(page.getByRole('button', { name: '登录工作台' })).toBeVisible()
})
