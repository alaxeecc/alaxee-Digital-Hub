import { test, expect, type Page, type Route } from '@playwright/test'

const loadingViewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
] as const

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => { resolve = done })
  return { promise, resolve }
}

function fulfillJson(route: Route, body: unknown, headers: Record<string, string> = {}) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'Content-Range, Preference-Applied',
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

async function installPrivateReadMocks(page: Page) {
  const settingsGate = deferred()
  const settingsRequested = deferred()
  const todoGate = deferred()
  const todoRequested = deferred()
  const bookmarkGate = deferred()
  const bookmarkRequested = deferred()
  const noteGate = deferred()
  const noteRequested = deferred()
  const noteFulfilled = deferred()

  // All account content is served from deterministic, read-only browser fixtures.
  // Only the session restore itself uses the QA account established by auth.setup.
  await page.route('**/rest/v1/user_settings*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    settingsRequested.resolve()
    await settingsGate.promise
    return fulfillJson(route, {
      theme: 'dark',
      accent: '#7c9cff',
      search_provider: 'google',
      weather_city: null,
      layout: null,
    })
  })
  await page.route('**/rest/v1/profiles*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    return fulfillJson(route, null)
  })
  await page.route('**/rest/v1/todos*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    todoRequested.resolve()
    await todoGate.promise
    return fulfillJson(route, [{
      id: 'qa-progressive-todo',
      title: 'QA progressive todo',
      is_completed: false,
      priority: 'normal',
      due_at: null,
    }], { 'content-range': '0-0/1' })
  })
  await page.route('**/rest/v1/bookmarks*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    bookmarkRequested.resolve()
    await bookmarkGate.promise
    return fulfillJson(route, [{
      id: 'qa-progressive-bookmark',
      title: 'QA progressive bookmark',
      url: 'https://example.invalid/qa-progressive',
      icon: '1',
      category: 'Tools',
      is_public: false,
      sort_order: 0,
    }], { 'content-range': '0-0/1' })
  })
  await page.route('**/rest/v1/notes*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    noteRequested.resolve()
    await noteGate.promise
    await fulfillJson(route, [{
      id: 'qa-stale-private-note',
      title: 'QA stale private note',
      content: 'This must never appear after the session changes.',
      is_pinned: true,
      updated_at: '2026-11-17T00:00:00.000Z',
    }], { 'content-range': '0-0/1' })
    noteFulfilled.resolve()
  })
  await page.route('**/auth/v1/logout*', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    return route.fulfill({
      status: 204,
      headers: { 'access-control-allow-origin': '*' },
      body: '',
    })
  })

  return {
    settingsGate,
    settingsRequested,
    todoGate,
    todoRequested,
    bookmarkGate,
    bookmarkRequested,
    noteGate,
    noteRequested,
    noteFulfilled,
  }
}

async function releaseHomeReads(mocks: Awaited<ReturnType<typeof installPrivateReadMocks>>) {
  mocks.settingsGate.resolve()
  mocks.todoGate.resolve()
  mocks.bookmarkGate.resolve()
  mocks.noteGate.resolve()
}

for (const viewport of loadingViewports) {
  test(`Home hydrates content independently and clears private data on sign-out (${viewport.name})`, async ({ page }, testInfo) => {
    const mocks = await installPrivateReadMocks(page)
    await page.setViewportSize({ width: viewport.width, height: viewport.height })

    try {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await mocks.settingsRequested.promise

      // The account-specific layout is still being restored, but the home shell
      // and a stable, responsive placeholder are already on screen.
      await expect(page.locator('.home-view')).toBeVisible()
      await expect(page.locator('.home-layout-loading')).toBeVisible()
      await expect(page.locator('.home-loading-surface')).toHaveCount(5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true)
      await testInfo.attach(`home-loading-${viewport.name}`, {
        body: await page.screenshot({ animations: 'disabled' }),
        contentType: 'image/png',
      })

      mocks.settingsGate.resolve()
      await expect(page.locator('.home-layout-loading')).toHaveCount(0)
      await expect(page.getByRole('textbox', { name: '搜索网页或输入网址' })).toBeEnabled()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true)
      await mocks.todoRequested.promise
      await mocks.bookmarkRequested.promise
      await mocks.noteRequested.promise
      await expect(page.locator('.shortcut-card-skeleton')).toHaveCount(6)
      await expect(page.locator('[aria-label="正在加载待办"] .workspace-focus-skeleton-item')).toHaveCount(3)
      await expect(page.locator('[aria-label="正在加载笔记"] .workspace-focus-skeleton-item')).toHaveCount(2)

      // Finishing one collection does not wait for the other two.
      mocks.todoGate.resolve()
      await expect(page.getByText('QA progressive todo', { exact: true })).toBeVisible()
      await expect(page.locator('.shortcut-card-skeleton')).toHaveCount(6)
      await expect(page.locator('[aria-label="正在加载笔记"]')).toBeVisible()

      mocks.bookmarkGate.resolve()
      await expect(page.getByText('QA progressive bookmark', { exact: true })).toBeVisible()
      await expect(page.locator('[aria-label="正在加载笔记"]')).toBeVisible()

      // Sign out while the private notes request is still in flight. Its late
      // response must not repopulate the guest home with the previous account's data.
      await page.locator('.account-trigger').click()
      await page.getByRole('menuitem', { name: '退出登录' }).click()
      await expect(page.getByRole('link', { name: '登录' })).toBeVisible()
      await expect(page.getByText('QA progressive todo', { exact: true })).toHaveCount(0)
      await expect(page.getByText('QA progressive bookmark', { exact: true })).toHaveCount(0)
      await expect(page.locator('[aria-label="正在加载笔记"]')).toHaveCount(0)

      mocks.noteGate.resolve()
      await mocks.noteFulfilled.promise
      await page.waitForTimeout(100)
      await expect(page.getByText('QA stale private note', { exact: true })).toHaveCount(0)
      await expect(page.locator('.home-widget.widget-bookmarks .shortcut-card')).toHaveCount(3)
    } finally {
      await releaseHomeReads(mocks)
    }
  })
}

test('authenticated Home restores every saved section after a full refresh', async ({ page }) => {
  const mocks = await installPrivateReadMocks(page)
  await releaseHomeReads(mocks)

  const expectHomeContent = async () => {
    await expect(page.locator('.home-layout-grid')).toBeVisible()
    await expect(page.getByRole('textbox', { name: '搜索网页或输入网址' })).toBeVisible()
    await expect(page.getByText('QA progressive bookmark', { exact: true })).toBeVisible()
    await expect(page.getByText('QA progressive todo', { exact: true })).toBeVisible()
    await expect(page.getByText('QA stale private note', { exact: true })).toBeVisible()
  }

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expectHomeContent()

  await page.reload({ waitUntil: 'domcontentloaded' })
  await expectHomeContent()
})
