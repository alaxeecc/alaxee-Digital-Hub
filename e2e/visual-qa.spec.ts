import { test, expect, type Page } from '@playwright/test'

const routes = [
  { id: 'home', path: '/', selector: '.home-view' },
  { id: 'workspace', path: '/workspace', selector: '.workspace-view' },
  { id: 'settings', path: '/settings', selector: '.settings-view' },
] as const

const viewports = [
  { id: 'wide-2560', width: 2560, height: 1440 },
  { id: 'desktop-1440', width: 1440, height: 900 },
  { id: 'tablet-1024', width: 1024, height: 768 },
  { id: 'tablet-900', width: 900, height: 900 },
  { id: 'tablet-820', width: 820, height: 900 },
  { id: 'tablet-768', width: 768, height: 900 },
  { id: 'mobile-390', width: 390, height: 844 },
  { id: 'narrow-320', width: 320, height: 720 },
] as const

async function stabilizePage(page: Page) {
  // Keep weather cards deterministic without depending on a third-party API.
  await page.route('**/geocoding-api.open-meteo.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      results: [{
        name: 'Seoul',
        latitude: 37.5665,
        longitude: 126.978,
        country: 'South Korea',
        admin1: 'Seoul',
      }],
    }),
  }))
  await page.route('**/api.open-meteo.com/v1/forecast**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      current: {
        time: '2026-11-01T12:00',
        temperature_2m: 17,
        relative_humidity_2m: 48,
        apparent_temperature: 16,
        weather_code: 2,
        wind_speed_10m: 2.4,
      },
      daily: {
        time: ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'],
        weather_code: [2, 1, 3, 61, 0],
        temperature_2m_max: [20, 21, 18, 16, 19],
        temperature_2m_min: [12, 13, 11, 10, 12],
        precipitation_probability_max: [10, 5, 20, 70, 0],
        sunrise: ['2026-11-01T06:50', '2026-11-02T06:51', '2026-11-03T06:52', '2026-11-04T06:53', '2026-11-05T06:54'],
        sunset: ['2026-11-01T17:25', '2026-11-02T17:24', '2026-11-03T17:23', '2026-11-04T17:22', '2026-11-05T17:21'],
      },
    }),
  }))
}

for (const routeInfo of routes) {
  for (const viewport of viewports) {
    test(`${routeInfo.id}: ${viewport.id} (${viewport.width}×${viewport.height})`, async ({ page }, testInfo) => {
      const pageErrors: string[] = []
      const consoleErrors: string[] = []
      page.on('pageerror', (error) => pageErrors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') consoleErrors.push(message.text())
      })

      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      await stabilizePage(page)
      await page.goto(routeInfo.path, { waitUntil: 'domcontentloaded' })
      await expect(page.locator(routeInfo.selector)).toBeVisible()

      if (routeInfo.id === 'workspace') {
        await expect(page.locator('.workspace-overview')).toBeVisible()
      }
      if (routeInfo.id === 'settings') {
        await expect(page.locator('.settings-grid')).toBeVisible()
        await expect(page.locator('.settings-actions')).toBeVisible()
      }
      if (routeInfo.id === 'home') {
        await expect(page.locator('.home-widget').first()).toBeVisible()
      }

      await page.evaluate(() => document.fonts.ready)
      await page.addStyleTag({
        content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }',
      })
      await page.waitForTimeout(200)

      const metrics = await page.evaluate(() => ({
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        documentClientWidth: document.documentElement.clientWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        documentHeight: document.documentElement.scrollHeight,
        devicePixelRatio: window.devicePixelRatio,
      }))
      const cardSelector = routeInfo.id === 'home'
        ? '.home-widget'
        : routeInfo.id === 'workspace'
          ? '.workspace-grid > .content-card'
          : '.settings-grid > .content-card'
      const cardMetrics = await page.locator(cardSelector).evaluateAll((elements) => elements.map((element) => {
        const card = element as HTMLElement
        const rect = card.getBoundingClientRect()
        return {
          className: card.className,
          width: Math.round(rect.width * 100) / 100,
          clientWidth: card.clientWidth,
          scrollWidth: card.scrollWidth,
        }
      }))

      // Sticky elements are pinned to one viewport position in a full-page capture.
      // Save a real viewport image first, then make the document-flow capture neutral.
      if (routeInfo.id === 'settings') {
        await page.screenshot({
          path: testInfo.outputPath(`${routeInfo.id}-${viewport.id}-viewport.png`),
          fullPage: false,
          animations: 'disabled',
        })
        await page.addStyleTag({
          content: '.settings-actions { position: static !important; }',
        })
      }

      const screenshotPath = testInfo.outputPath(`${routeInfo.id}-${viewport.id}.png`)
      await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled' })
      await testInfo.attach('viewport-metrics', {
        body: Buffer.from(JSON.stringify({ route: routeInfo, viewport, metrics, cardMetrics }, null, 2)),
        contentType: 'application/json',
      })
      await testInfo.attach('console-errors', {
        body: Buffer.from(consoleErrors.join('\n') || '(none)'),
        contentType: 'text/plain',
      })

      expect(metrics.documentScrollWidth, 'Document should not overflow horizontally.').toBeLessThanOrEqual(viewport.width + 1)
      expect(metrics.bodyScrollWidth, 'Body should not overflow horizontally.').toBeLessThanOrEqual(viewport.width + 1)
      if (viewport.width >= 768 && viewport.width <= 900) {
        const overflowingCards = cardMetrics.filter((card) => card.scrollWidth > card.clientWidth + 2)
        expect(overflowingCards, 'Tablet cards should not clip or horizontally overflow their own content area.').toEqual([])
      }
      expect(pageErrors, 'No uncaught browser runtime errors.').toEqual([])
    })
  }
}

test('public Home stays visible and usable while an expired session is restored', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const storageKey = Object.keys(localStorage).find((key) => key.endsWith('-auth-token'))
    if (!storageKey) return
    try {
      const session = JSON.parse(localStorage.getItem(storageKey) || 'null')
      if (session && typeof session === 'object') {
        session.expires_at = 0
        localStorage.setItem(storageKey, JSON.stringify(session))
      }
    } catch {
      // Leave an unreadable auth entry untouched; the normal auth recovery path will report it.
    }
  })
  await page.route('**/auth/v1/token*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200))
    await route.continue()
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  // Public Home must render independently from the background auth restoration.
  await expect(page.locator('.app-startup')).toHaveCount(0)
  await expect(page.locator('.home-view')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '正在恢复会话' })).toBeVisible()
  await expect(page.getByRole('button', { name: '资源库' })).toBeEnabled()
  await expect(page.getByRole('link', { name: '登录' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('home-visible-during-session-restore.png') })

  // Account-dependent actions become available after auth initialization completes.
  await expect(page.getByRole('status').filter({ hasText: '正在恢复会话' })).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByRole('button', { name: '打开全局搜索' })).toBeEnabled()
})
test('home layout editor opens and closes without saving changes', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '自定义主页' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('heading', { name: '自定义主页' })).toBeVisible()
  await page.getByRole('button', { name: '关闭编辑器' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('workspace bookmark editor opens and closes without writing data', async ({ page }) => {
  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '添加入口' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('heading', { name: '添加快捷入口' })).toBeVisible()
  await page.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('Workspace overview editor previews visibility, order and width changes without saving', async ({ page }) => {
  await mockBalancedDashboardLayout(page)
  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
  const overview = page.locator('.workspace-overview')
  await expect(overview).toBeVisible()
  const readOverviewOrder = () => overview.locator('.workspace-stat').evaluateAll((elements) =>
    elements.map((element) => element.querySelector('span')?.textContent?.trim() || ''),
  )
  const originalOrder = await readOverviewOrder()
  await expect(overview.locator('.workspace-stat')).toHaveCount(originalOrder.length)

  await page.getByRole('button', { name: '自定义概览' }).click()
  const editor = page.getByRole('region', { name: '自定义工作台概览' })
  await expect(editor).toBeVisible()

  const notesOption = editor.locator('.workspace-dashboard-option').filter({ hasText: '最近笔记' })
  await notesOption.getByRole('checkbox').uncheck()
  await notesOption.getByRole('combobox').selectOption('6')
  await notesOption.getByRole('button', { name: '上移概览卡片：最近笔记' }).click()

  // Draft edits must not change the rendered overview until the user presses Save.
  await expect(overview.locator('.workspace-stat')).toHaveCount(originalOrder.length)
  expect(await readOverviewOrder()).toEqual(originalOrder)

  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(overview.locator('.workspace-stat')).toHaveCount(originalOrder.length)
  expect(await readOverviewOrder()).toEqual(originalOrder)
})
test('Cloudflare analytics overview uses owner-only observed metrics and can be refreshed', async ({ page }, testInfo) => {
  let requestCount = 0
  await page.route('**/api/cloudflare/metrics', async (route) => {
    requestCount += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        state: 'fresh',
        source: 'cloudflare-graphql',
        period: 'last-24-hours',
        periodStart: '2026-10-31T00:00:00.000Z',
        periodEnd: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
        metrics: { requests: 12500, errors: 7, subrequests: 3400, cpuP50Ms: 3.2, cpuP99Ms: 12.5 },
      }),
    })
  })

  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.workspace-overview')).toBeVisible()
  await page.getByRole('button', { name: '自定义概览' }).click()

  const editor = page.getByRole('region', { name: '自定义工作台概览' })
  const option = editor.locator('.workspace-dashboard-option').filter({ hasText: 'Cloudflare Workers' })
  const toggle = option.getByRole('checkbox')
  const width = option.getByRole('combobox')
  const originalVisible = await toggle.isChecked()
  const originalSpan = await width.inputValue()
  let saveAttempted = false

  async function saveCloudflareWidget(visible: boolean, span: string) {
    const row = page.getByRole('region', { name: '自定义工作台概览' })
      .locator('.workspace-dashboard-option').filter({ hasText: 'Cloudflare Workers' })
    await row.getByRole('checkbox').setChecked(visible)
    await row.getByRole('combobox').selectOption(span)
    await page.getByRole('button', { name: /保存布局/ }).click()
    await expect(page.locator('.workspace-feedback')).toContainText('工作台概览布局已保存。')
    await expect(page.locator('.workspace-dashboard-editor')).toHaveCount(0)
  }

  try {
    saveAttempted = true
    await saveCloudflareWidget(true, '6')

    const card = page.locator('.workspace-stat-cloudflare-analytics')
    await expect(card).toBeVisible()
    await expect(card).toContainText('12,500')
    await expect(card).toContainText('3,400')
    await expect(card).toContainText('3.2 ms / 12.5 ms')
    await expect(card).toContainText('流量分析数据，不等同账单计量。')
    await expect.poll(() => requestCount).toBeGreaterThan(0)

    await testInfo.attach('cloudflare-analytics-card-preview', {
      body: await page.screenshot({ animations: 'disabled' }),
      contentType: 'image/png',
    })

    await card.getByRole('button', { name: '刷新数据' }).click()
    await expect.poll(() => requestCount).toBeGreaterThan(1)
    await expect(card).toContainText('已更新')
  } finally {
    if (saveAttempted) {
      await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.workspace-overview')).toBeVisible()
      await page.getByRole('button', { name: '自定义概览' }).click()
      await saveCloudflareWidget(originalVisible, originalSpan)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.locator('.workspace-overview')).toBeVisible()
      await expect(page.locator('.workspace-stat-cloudflare-analytics')).toHaveCount(originalVisible ? 1 : 0)
    }
  }
})

test('Workspace overview layout persists after refresh and is restored', async ({ page }, testInfo) => {
  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.workspace-overview')).toBeVisible()
  await page.getByRole('button', { name: '自定义概览' }).click()

  const editor = page.getByRole('region', { name: '自定义工作台概览' })
  const notesOption = editor.locator('.workspace-dashboard-option').filter({ hasText: '最近笔记' })
  const notesToggle = notesOption.getByRole('checkbox')
  const notesWidth = notesOption.getByRole('combobox')
  const originalVisible = await notesToggle.isChecked()
  const originalSpan = await notesWidth.inputValue()
  const changedVisible = !originalVisible
  const changedSpan = originalSpan === '3' ? '6' : '3'
  let saveAttempted = false

  async function saveNotesWidget(visible: boolean, span: string) {
    const option = page.getByRole('region', { name: '自定义工作台概览' })
      .locator('.workspace-dashboard-option').filter({ hasText: '最近笔记' })
    await option.getByRole('checkbox').setChecked(visible)
    await option.getByRole('combobox').selectOption(span)
    await page.getByRole('button', { name: /保存布局/ }).click()
    await expect(page.locator('.workspace-feedback')).toContainText('工作台概览布局已保存。')
    await expect(page.locator('.workspace-dashboard-editor')).toHaveCount(0)
  }

  try {
    saveAttempted = true
    await saveNotesWidget(changedVisible, changedSpan)
    const notesCard = page.locator('.workspace-stat-notes')
    await expect(notesCard).toHaveCount(changedVisible ? 1 : 0)
    if (changedVisible) {
      await expect.poll(() => notesCard.evaluate((element) => (element as HTMLElement).style.gridColumn))
        .toBe(`span ${changedSpan}`)
    }

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('.workspace-overview')).toBeVisible()
    await expect(page.locator('.workspace-stat-notes')).toHaveCount(changedVisible ? 1 : 0)
    if (changedVisible) {
      await expect.poll(() => page.locator('.workspace-stat-notes')
        .evaluate((element) => (element as HTMLElement).style.gridColumn))
        .toBe(`span ${changedSpan}`)
    }

    await testInfo.attach('workspace-overview-persistence', {
      body: Buffer.from(JSON.stringify({
        originalVisible, originalSpan, persistedVisible: changedVisible, persistedSpan: changedSpan,
      })),
      contentType: 'application/json',
    })
  } finally {
    if (saveAttempted) {
      await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.workspace-overview')).toBeVisible()
      await page.getByRole('button', { name: '自定义概览' }).click()
      await saveNotesWidget(originalVisible, originalSpan)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.locator('.workspace-overview')).toBeVisible()
      await expect(page.locator('.workspace-stat-notes')).toHaveCount(originalVisible ? 1 : 0)
      if (originalVisible) {
        await expect.poll(() => page.locator('.workspace-stat-notes')
          .evaluate((element) => (element as HTMLElement).style.gridColumn))
          .toBe(`span ${originalSpan}`)
      }
    }
  }
})



test('Home and Workspace cards keep a consistent desktop layout rhythm', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const privateServices = [
    { id: 'qa-private-pan', title: 'Private Storage', url: 'https://private-storage.example.test/', icon: 'P', category: '个人服务', is_public: false, sort_order: 20 },
    { id: 'qa-private-node', title: 'Private Node', url: 'https://private-node.example.test/', icon: 'N', category: '个人服务', is_public: false, sort_order: 21 },
  ]
  await mockBookmarkCollection(page, 6, privateServices)
  await mockBalancedDashboardLayout(page)
  await stabilizePage(page)

  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.workspace-overview')).toBeVisible()
  const visibleOverviewCards = page.locator('.workspace-overview .workspace-stat:visible')
  const visibleOverviewCardCount = await visibleOverviewCards.count()
  expect(visibleOverviewCardCount, 'Workspace should render at least one enabled overview card.').toBeGreaterThan(0)
  const overviewRows = await visibleOverviewCards.evaluateAll((elements) => {
    const rows: Array<{ top: number; heights: number[] }> = []
    for (const element of elements) {
      const rect = element.getBoundingClientRect()
      const row = rows.find((candidate) => Math.abs(candidate.top - rect.top) <= 2)
      if (row) {
        row.heights.push(rect.height)
      } else {
        rows.push({ top: rect.top, heights: [rect.height] })
      }
    }
    return rows
  })
  expect(overviewRows.reduce((count, row) => count + row.heights.length, 0))
    .toBe(visibleOverviewCardCount)
  const comparableOverviewRows = overviewRows.filter((row) => row.heights.length > 1)
  for (const [index, row] of comparableOverviewRows.entries()) {
    expect(
      Math.max(...row.heights) - Math.min(...row.heights),
      `Workspace overview cards in row ${index + 1} should align to a common row height.`,
    ).toBeLessThanOrEqual(1)
  }

  const taskPanelBounds = await page.locator('.workspace-grid > .todo-panel, .workspace-grid > .notes-panel').evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect()
      return { top: rect.top, height: rect.height }
    }),
  )
  expect(taskPanelBounds).toHaveLength(2)
  expect(Math.abs(taskPanelBounds[0]!.top - taskPanelBounds[1]!.top), 'Todo and Notes cards should share a row.')
    .toBeLessThanOrEqual(2)
  expect(Math.abs(taskPanelBounds[0]!.height - taskPanelBounds[1]!.height), 'Todo and Notes cards should have matching heights.')
    .toBeLessThanOrEqual(1)

  await testInfo.attach('workspace-card-alignment', {
    body: Buffer.from(JSON.stringify({ overviewRows, taskPanelBounds }, null, 2)),
    contentType: 'application/json',
  })
  await page.screenshot({ path: testInfo.outputPath('workspace-card-alignment.png'), fullPage: true, animations: 'disabled' })

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expectHomeWidgetGalleryReady(page)
  const homeMetrics = await page.evaluate(() => {
    const hero = document.querySelector<HTMLElement>('.home-widget.widget-hero')
    const weather = document.querySelector<HTMLElement>('.home-widget.widget-weather')
    const shortcutCards = Array.from(document.querySelectorAll<HTMLElement>('.shortcut-card'))
    const serviceCards = Array.from(document.querySelectorAll<HTMLElement>('.personal-service-card'))
    return {
      heroHeight: hero?.getBoundingClientRect().height ?? 0,
      weatherHeight: weather?.getBoundingClientRect().height ?? 0,
      shortcutHeights: shortcutCards.map((card) => card.getBoundingClientRect().height),
      serviceHeights: serviceCards.map((card) => card.getBoundingClientRect().height),
    }
  })
  expect(Math.abs(homeMetrics.heroHeight - homeMetrics.weatherHeight), 'Home Hero and Weather should have matching row heights.')
    .toBeLessThanOrEqual(1)
  expect(Math.max(...homeMetrics.shortcutHeights) - Math.min(...homeMetrics.shortcutHeights), 'Home shortcut tiles should have matching heights.')
    .toBeLessThanOrEqual(1)
  expect(homeMetrics.serviceHeights).toHaveLength(2)
  expect(Math.max(...homeMetrics.serviceHeights) - Math.min(...homeMetrics.serviceHeights), 'Home personal-service tiles should have matching heights.')
    .toBeLessThanOrEqual(1)

  await testInfo.attach('home-card-alignment', {
    body: Buffer.from(JSON.stringify(homeMetrics, null, 2)),
    contentType: 'application/json',
  })
  await page.screenshot({ path: testInfo.outputPath('home-card-alignment.png'), fullPage: true, animations: 'disabled' })
})

const keyboardDialogCases = [
  { name: 'home layout editor', path: '/', trigger: '自定义主页', heading: '自定义主页' },
  { name: 'workspace bookmark editor', path: '/workspace', trigger: '添加入口', heading: '添加快捷入口' },
] as const

for (const dialogCase of keyboardDialogCases) {
  test(`${dialogCase.name} traps keyboard focus and restores it after Escape`, async ({ page }) => {
    await page.goto(dialogCase.path, { waitUntil: 'domcontentloaded' })
    const trigger = page.getByRole('button', { name: dialogCase.trigger })
    await expect(trigger).toBeVisible()
    await trigger.focus()
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading', { name: dialogCase.heading })).toBeVisible()

    const firstButton = dialog.getByRole('button').first()
    const lastButton = dialog.getByRole('button').last()
    await expect(firstButton).toBeFocused()

    const focusOutline = await firstButton.evaluate((element) => {
      const style = window.getComputedStyle(element)
      return { style: style.outlineStyle, width: style.outlineWidth }
    })
    expect(focusOutline, 'Keyboard focus must have a visible outline.').toEqual({ style: 'solid', width: '2px' })

    await page.keyboard.press('Shift+Tab')
    await expect(lastButton).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(firstButton).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
}


test('command palette supports keyboard search, result navigation and focus return', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const launcher = page.getByRole('button', { name: '打开全局搜索' })
  await expect(launcher).toBeVisible()
  await launcher.focus()
  await page.keyboard.press('Control+k')

  const dialog = page.getByRole('dialog', { name: '全局搜索与快速操作' })
  await expect(dialog).toBeVisible()
  const search = dialog.getByRole('searchbox', { name: '全局搜索' })
  await expect(search).toBeFocused()
  await search.fill('打开')

  const options = dialog.getByRole('option')
  await expect(options.first()).toBeVisible()
  await expect.poll(() => options.count()).toBeGreaterThan(1)
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')

  await search.press('ArrowDown')
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
  await search.press('ArrowUp')
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')

  await page.keyboard.press('Shift+Tab')
  await expect(options.last()).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(search).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(launcher).toBeFocused()
})

test('resource library is lazy-loaded from navigation and can reopen from the command palette', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const drawer = page.getByRole('dialog', { name: '资源书签库' })
  await expect(drawer).toHaveCount(0)

  await page.getByRole('button', { name: '资源库' }).click()
  await expect(drawer).toBeVisible()
  await page.getByRole('button', { name: '关闭资源书签库' }).click()
  await expect(drawer).toHaveCount(0)

  await page.keyboard.press('Control+k')
  const palette = page.getByRole('dialog', { name: '全局搜索与快速操作' })
  await expect(palette).toBeVisible()
  await palette.getByRole('option', { name: /打开资源书签库/ }).click()
  await expect(drawer).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
})

test('quick action overlay loads only when a quick action is first requested', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.home-view')).toBeVisible()
  await expect(page.locator('.account-menu-wrap')).toBeVisible()

  const dialog = page.getByRole('dialog', { name: '新建待办' })
  await expect(dialog).toHaveCount(0)
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('alaxee:quick-action', { detail: { kind: 'todo' } }))
  })
  await expect(dialog).toBeVisible()
})

test('Settings category navigation preserves unsaved values across panels', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/settings', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true')

  const displayName = page.getByLabel('显示名称')
  const draftName = 'QA navigation draft'
  await displayName.fill(draftName)

  const nav = page.getByRole('navigation', { name: '设置分类' })
  await nav.getByRole('button', { name: /外观与壁纸/ }).click()
  await expect(page.locator('#appearance-settings')).toBeVisible()
  await expect(page.locator('#profile-settings')).toBeHidden()
  await nav.getByRole('button', { name: /搜索与天气/ }).click()
  await expect(page.locator('#search-settings')).toBeVisible()
  await nav.getByRole('button', { name: /公开与权限/ }).click()
  await expect(page.locator('.public-settings')).toBeVisible()
  await nav.getByRole('button', { name: /数据备份/ }).click()
  await expect(page.locator('.backup-card')).toBeVisible()

  await page.setViewportSize({ width: 390, height: 844 })
  await nav.getByRole('button', { name: /个人资料/ }).click()
  await expect(page.locator('#profile-settings')).toBeVisible()
  await expect(displayName).toHaveValue(draftName)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow, 'Mobile Settings navigation should not cause horizontal overflow.').toBe(false)
})

for (const viewport of [
  { id: 'desktop', width: 1440, height: 900 },
  { id: 'mobile', width: 390, height: 844 },
]) {
  test(`settings save action stays compact and follows the settings content (${viewport.id})`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/settings', { waitUntil: 'domcontentloaded' })

    const settingsGrid = page.locator('.settings-grid')
    const saveActions = page.locator('.settings-actions')
    await expect(settingsGrid).toBeVisible()
    await expect(saveActions.getByRole('button', { name: /保存设置/ })).toBeVisible()

    const metrics = await page.evaluate(() => {
      const grid = document.querySelector<HTMLElement>('.settings-grid')
      const actions = document.querySelector<HTMLElement>('.settings-actions')
      if (!grid || !actions || !actions.parentElement) return null

      // A sticky element's current viewport box is intentionally offset while
      // scrolling. Temporarily measure its normal-flow position instead.
      const originalInlinePosition = actions.style.position
      actions.style.position = 'static'
      const gridBottom = grid.getBoundingClientRect().bottom
      const actionsTop = actions.getBoundingClientRect().top
      const actionsWidth = actions.getBoundingClientRect().width
      const parentRect = actions.parentElement.getBoundingClientRect()
      const actionsRight = actions.getBoundingClientRect().right
      actions.style.position = originalInlinePosition

      return {
        gridBottom,
        actionsTop,
        actionsWidth,
        parentWidth: parentRect.width,
        rightGap: Math.abs(parentRect.right - actionsRight),
      }
    })

    expect(metrics, 'Settings layout elements should be measurable.').not.toBeNull()
    expect(metrics!.actionsTop, 'The save action must follow the settings grid in normal document flow.')
      .toBeGreaterThanOrEqual(metrics!.gridBottom - 1)
    expect(metrics!.actionsWidth, 'The save action should not stretch across the empty page width.')
      .toBeLessThanOrEqual(Math.min(320, metrics!.parentWidth * 0.85))
    expect(metrics!.rightGap, 'The compact save action should align to the right edge.')
      .toBeLessThanOrEqual(2)
  })
}



test('Home fits the first screen with six private services and four quick links on desktop', async ({ page }) => {
  const privateServices = Array.from({ length: 6 }, (_, index) => ({
    id: `qa-private-service-${index + 1}`,
    title: `Private Service ${index + 1}`,
    url: `https://private-service-${index + 1}.example.test/`,
    icon: String(index + 1),
    category: '个人服务',
    is_public: false,
    sort_order: index,
  }))
  const quickLinks = makeBookmarkFixture(8).map((bookmark, index) => ({
    ...bookmark,
    id: `qa-home-quick-${index + 1}`,
  }))

  await mockBookmarkCollection(page, 0, [...privateServices, ...quickLinks])
  await mockBalancedDashboardLayout(page)
  await stabilizePage(page)

  for (const viewport of [
    { id: 'wide-desktop-1920x1080', width: 1920, height: 1080 },
    { id: 'desktop-1440x900', width: 1440, height: 900 },
    { id: 'short-desktop-1280x800', width: 1280, height: 800 },
    { id: 'short-1440x768', width: 1440, height: 768 },
    { id: 'low-1280x720', width: 1280, height: 720 },
    { id: 'narrow-1024x768', width: 1024, height: 768 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.home-view')).toBeVisible()
    await expect(page.locator('.personal-service-card')).toHaveCount(6, { timeout: 20_000 })
    await expect(page.locator('.shortcut-card')).toHaveCount(8, { timeout: 20_000 })
    await expect(page.locator('.workspace-teaser')).toBeVisible()
    await expect(page.locator('.app-shell')).toHaveClass(/app-shell-home/)
    await page.evaluate(() => document.fonts.ready)

    const metrics = await page.evaluate(() => {
      const shell = document.querySelector<HTMLElement>('.app-shell')
      const main = document.querySelector<HTMLElement>('.app-shell > .main-content')
      const home = document.querySelector<HTMLElement>('.home-view')
      const serviceCards = Array.from(document.querySelectorAll<HTMLElement>('.personal-service-card'))
      const shortcutCards = Array.from(document.querySelectorAll<HTMLElement>('.shortcut-card'))
      const workspace = document.querySelector<HTMLElement>('.workspace-teaser')
      const footer = document.querySelector<HTMLElement>('.footer')
      const homeRect = home?.getBoundingClientRect()
      const homeContent = Array.from(document.querySelectorAll<HTMLElement>(
        '.home-view .home-toolbar, .home-view .home-widget, .home-view .personal-service-card, .home-view .shortcut-card, .app-shell-home > .footer',
      ))
      const homeContentOutsideViewport = homeContent.filter((element) => {
        const rect = element.getBoundingClientRect()
        return rect.top < -1 || rect.bottom > window.innerHeight + 1
      }).length
      const homeChildrenOutsideBounds = homeContent.filter((element) => {
        if (!homeRect || !element.closest('.home-view')) return false
        const rect = element.getBoundingClientRect()
        return rect.top < homeRect.top - 1 || rect.bottom > homeRect.bottom + 1
      }).length
      const bottoms = [...serviceCards, ...shortcutCards, ...(workspace ? [workspace] : []), ...(footer ? [footer] : [])]
        .map((element) => Math.round(element.getBoundingClientRect().bottom))
      return {
        viewportHeight: window.innerHeight,
        documentHeight: document.documentElement.scrollHeight,
        documentClientHeight: document.documentElement.clientHeight,
        bodyHeight: document.body.scrollHeight,
        shellHeight: shell?.getBoundingClientRect().height ?? 0,
        mainHeight: main?.clientHeight ?? 0,
        mainScrollHeight: main?.scrollHeight ?? 0,
        homeHeight: home?.clientHeight ?? 0,
        homeScrollHeight: home?.scrollHeight ?? 0,
        homeFitLevel: Number(home?.dataset.homeFitLevel ?? 0),
        homeContentOutsideViewport,
        homeChildrenOutsideBounds,
        footerBottom: Math.round(footer?.getBoundingClientRect().bottom ?? 0),
        lowestContentBottom: Math.max(...bottoms),
        scrollTop: window.scrollY,
      }
    })
    console.log(`[home-viewport-lock:${viewport.id}] ${JSON.stringify(metrics)}`)
    expect(metrics.documentHeight).toBeLessThanOrEqual(metrics.documentClientHeight + 1)
    expect(metrics.bodyHeight).toBeLessThanOrEqual(metrics.viewportHeight + 1)
    expect(metrics.mainScrollHeight).toBeLessThanOrEqual(metrics.mainHeight + 1)
    expect(metrics.homeScrollHeight).toBeLessThanOrEqual(metrics.homeHeight + 1)
    expect(metrics.homeFitLevel).toBeGreaterThanOrEqual(0)
    expect(metrics.homeFitLevel).toBeLessThanOrEqual(2)
    expect(metrics.homeContentOutsideViewport, 'Every Home widget, service tile, shortcut and footer must remain inside the viewport.')
      .toBe(0)
    expect(metrics.homeChildrenOutsideBounds, 'No Home child may be clipped by the fixed-height Home container.')
      .toBe(0)
    expect(metrics.lowestContentBottom).toBeLessThanOrEqual(metrics.viewportHeight + 1)
    expect(metrics.scrollTop).toBe(0)

    await page.mouse.move(viewport.width / 2, viewport.height - 8)
    await page.mouse.wheel(0, 500)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  }
})


test('Home auto-reflows a stacked custom layout and keeps twelve private services visible', async ({ page }) => {
  const privateServices = Array.from({ length: 12 }, (_, index) => ({
    id: `qa-stacked-private-service-${index + 1}`,
    title: `Private Service ${index + 1}`,
    url: `https://private-service-${index + 1}.example.test/`,
    icon: String((index % 9) + 1),
    category: '个人服务',
    is_public: false,
    sort_order: index,
  }))
  const quickLinks = makeBookmarkFixture(8).map((bookmark, index) => ({
    ...bookmark,
    id: `qa-stacked-home-quick-${index + 1}`,
  }))

  await mockBookmarkCollection(page, 0, [...privateServices, ...quickLinks])
  await mockBalancedDashboardLayout(page, true)
  await stabilizePage(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const home = page.locator('.home-view')
  await expect(home).toBeVisible()
  await expect(page.locator('.personal-service-card')).toHaveCount(12, { timeout: 20_000 })
  await expect(page.locator('.shortcut-card')).toHaveCount(8, { timeout: 20_000 })
  await expect(page.locator('.home-widget')).toHaveCount(5)
  await page.evaluate(() => document.fonts.ready)
  await expect(home).toHaveAttribute('data-home-fit-level', /^[12]$/)
  await expect.poll(
    () => home.evaluate((element) => element.scrollHeight - element.clientHeight),
    { message: 'The adaptive Home density pass must finish with no internal vertical overflow.', timeout: 5_000 },
  ).toBeLessThanOrEqual(1)

  const metrics = await page.evaluate(() => {
    const shell = document.querySelector<HTMLElement>('.app-shell')
    const main = document.querySelector<HTMLElement>('.app-shell > .main-content')
    const homeElement = document.querySelector<HTMLElement>('.home-view')
    const footer = document.querySelector<HTMLElement>('.app-shell-home > .footer')
    const cards = Array.from(document.querySelectorAll<HTMLElement>(
      '.personal-service-card, .shortcut-card, .home-widget, .home-toolbar, .app-shell-home > .footer',
    ))
    const viewportHeight = window.innerHeight
    const documentHeight = document.documentElement.scrollHeight
    const homeChildrenOutsideViewport = cards.filter((element) => {
      const rect = element.getBoundingClientRect()
      return rect.top < -1 || rect.bottom > viewportHeight + 1
    }).length
    const homeRect = homeElement?.getBoundingClientRect()
    const homeChildrenOutsideBounds = cards.filter((element) => {
      if (!homeRect || !element.closest('.home-view')) return false
      const rect = element.getBoundingClientRect()
      return rect.top < homeRect.top - 1 || rect.bottom > homeRect.bottom + 1
    }).length
    return {
      viewportHeight,
      documentHeight,
      documentClientHeight: document.documentElement.clientHeight,
      mainHeight: main?.clientHeight ?? 0,
      mainScrollHeight: main?.scrollHeight ?? 0,
      homeHeight: homeElement?.clientHeight ?? 0,
      homeScrollHeight: homeElement?.scrollHeight ?? 0,
      homeFitLevel: Number(homeElement?.dataset.homeFitLevel ?? 0),
      footerBottom: Math.round(footer?.getBoundingClientRect().bottom ?? 0),
      homeChildrenOutsideViewport,
      homeChildrenOutsideBounds,
      scrollTop: window.scrollY,
      shellHeight: shell?.getBoundingClientRect().height ?? 0,
    }
  })
  console.log(`[home-stacked-layout-fit:1280x720] ${JSON.stringify(metrics)}`)
  expect(metrics.documentHeight).toBeLessThanOrEqual(metrics.documentClientHeight + 1)
  expect(metrics.mainScrollHeight).toBeLessThanOrEqual(metrics.mainHeight + 1)
  expect(metrics.homeScrollHeight).toBeLessThanOrEqual(metrics.homeHeight + 1)
  expect(metrics.homeFitLevel).toBeGreaterThanOrEqual(1)
  expect(metrics.homeFitLevel).toBeLessThanOrEqual(2)
  expect(metrics.homeChildrenOutsideViewport).toBe(0)
  expect(metrics.homeChildrenOutsideBounds).toBe(0)
  expect(metrics.footerBottom).toBeLessThanOrEqual(metrics.viewportHeight + 1)
  expect(metrics.scrollTop).toBe(0)

  const compactSpans = await page.locator('.home-widget').evaluateAll((elements) =>
    elements.map((element) => (element as HTMLElement).style.gridColumn),
  )
  expect(compactSpans).toEqual(['span 7', 'span 5', 'span 12', 'span 8', 'span 4'])
  await page.mouse.move(640, 710)
  await page.mouse.wheel(0, 500)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('Home personal services only render private account bookmarks, with consistent navigation typography', async ({ page }, testInfo) => {
  const cases = [
    { id: 'desktop-1440', width: 1440, height: 900, columns: 3 },
    { id: 'mobile-390', width: 390, height: 844, columns: 2 },
    { id: 'narrow-320', width: 320, height: 720, columns: 1 },
  ] as const
  const personalBookmarks = [
    { id: 'qa-private-pan', title: 'Private Storage', url: 'https://private-storage.example.test/', icon: 'P', category: '个人服务', is_public: false, sort_order: 0 },
    { id: 'qa-private-node', title: 'Private Node', url: 'https://private-node.example.test/', icon: 'N', category: '个人服务', is_public: false, sort_order: 1 },
    { id: 'qa-public-service', title: 'Public Service', url: 'https://public-service.example.test', icon: 'S', category: '个人服务', is_public: true, sort_order: 2 },
    { id: 'qa-general-link', title: 'General Bookmark', url: 'https://general-link.example.test', icon: 'G', category: 'Tools', is_public: false, sort_order: 3 },
  ]

  for (const viewport of cases) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await mockBookmarkCollection(page, 0, personalBookmarks)
    await stabilizePage(page)
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const cards = page.locator('.personal-service-card')
    await expect(cards).toHaveCount(2, { timeout: 20_000 })
    await expect(page.locator('.personal-service-card[data-service-id="qa-private-pan"]')).toHaveAttribute('href', 'https://private-storage.example.test/')
    await expect(page.locator('.personal-service-card[data-service-id="qa-private-node"]')).toHaveAttribute('href', 'https://private-node.example.test/')
    await expect(page.locator('.personal-service-card[data-service-id="qa-private-pan"] .personal-service-status')).toHaveText('仅当前账户可见')
    await expect(page.locator('.personal-service-card[data-service-id="qa-private-node"] .personal-service-status')).toHaveText('仅当前账户可见')
    await expect(page.locator('.personal-service-card[data-service-id="qa-public-service"]')).toHaveCount(0)

    const shortcuts = page.locator('.shortcut-card')
    await expect(shortcuts).toHaveCount(2)
    await expect(shortcuts).toContainText(['Public Service', 'General Bookmark'])

    const gridMetrics = await page.locator('.personal-service-grid').evaluate((element) => {
      const grid = element as HTMLElement
      const serviceCards = Array.from(grid.querySelectorAll<HTMLElement>('.personal-service-card'))
      const bounds = serviceCards.map((card) => card.getBoundingClientRect())
      return {
        columns: getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length,
        clientWidth: grid.clientWidth,
        scrollWidth: grid.scrollWidth,
        rowTops: bounds.map((rect) => Math.round(rect.top)),
        cardHeights: bounds.map((rect) => rect.height),
      }
    })
    expect(gridMetrics.columns, `Personal service cards should use the intended ${viewport.id} grid.`).toBe(viewport.columns)
    expect(gridMetrics.scrollWidth, 'Personal services must not overflow their own grid.').toBeLessThanOrEqual(gridMetrics.clientWidth + 1)
    expect(Math.max(...gridMetrics.cardHeights) - Math.min(...gridMetrics.cardHeights), 'Personal service tiles should share one consistent height.').toBeLessThanOrEqual(1)

    const navTypography = await page.locator('.top-nav .nav-link').evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element)
        return [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight].join('|')
      }),
    )
    expect(navTypography.length, 'Navigation links should be present.').toBeGreaterThan(0)
    expect(new Set(navTypography).size, 'Resource Library and route links must share one typography contract.').toBe(1)

    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({
      path: testInfo.outputPath(`home-personal-services-${viewport.id}.png`),
      fullPage: true,
      animations: 'disabled',
    })
    await testInfo.attach('personal-service-privacy-grid', {
      body: Buffer.from(JSON.stringify({ viewport, gridMetrics, visiblePrivateCardCount: await cards.count() }, null, 2)),
      contentType: 'application/json',
    })
  }
})

const bookmarkDensityCases = [
  { count: 4, viewport: { width: 1440, height: 900 } },
  { count: 5, viewport: { width: 1440, height: 900 } },
  { count: 8, viewport: { width: 1440, height: 900 } },
  { count: 12, viewport: { width: 1440, height: 900 } },
  { count: 20, viewport: { width: 1440, height: 900 } },
  { count: 5, viewport: { width: 390, height: 844 } },
  { count: 20, viewport: { width: 390, height: 844 } },
] as const

function makeBookmarkFixture(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(2, '0')
    return {
      id: `qa-bookmark-${number}`,
      title: `QA Shortcut ${number}`,
      url: `https://example.com/qa/${number}`,
      icon: String((index % 9) + 1),
      category: ['Tools', 'Development', 'Media', 'Reading'][index % 4],
      is_public: false,
      sort_order: index,
    }
  })
}

async function mockBookmarkCollection(page: Page, count: number, additionalRecords: Array<Record<string, unknown>> = []) {
  const records = [...makeBookmarkFixture(count), ...additionalRecords]
  const totalCount = records.length

  // Replace only read-only bookmark requests. No database rows are created,
  // updated or deleted by this density test.
  await page.route('**/rest/v1/bookmarks*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue()
      return
    }

    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-range': `0-${Math.max(0, totalCount - 1)}/${totalCount}`,
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Content-Range, Preference-Applied',
      },
      body: JSON.stringify(records),
    })
  })
}

async function mockBalancedDashboardLayout(page: Page, forceStackedWidgets = false) {
  await page.route('**/rest/v1/user_settings?*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue()
      return
    }

    const response = await route.fetch()
    const payload: unknown = await response.json()
    const patchRow = (candidate: unknown) => {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return candidate
      const row = candidate as Record<string, unknown>
      const currentLayout = row.layout && typeof row.layout === 'object' && !Array.isArray(row.layout)
        ? row.layout as Record<string, unknown>
        : {}
      const currentProfiles = currentLayout.layouts && typeof currentLayout.layouts === 'object' && !Array.isArray(currentLayout.layouts)
        ? currentLayout.layouts as Record<string, unknown>
        : {}
      return {
        ...row,
        layout: {
          ...currentLayout,
          version: 2,
          activeTemplate: 'balanced',
          layouts: {
            ...currentProfiles,
            balanced: {
              version: 1,
              template: 'balanced',
              density: 'comfortable',
              widgets: forceStackedWidgets
                ? [
                    { id: 'hero', visible: true, span: 12 },
                    { id: 'weather', visible: true, span: 12 },
                    { id: 'search', visible: true, span: 12 },
                    { id: 'bookmarks', visible: true, span: 12 },
                    { id: 'workspace', visible: true, span: 12 },
                  ]
                : [
                    { id: 'hero', visible: true, span: 7 },
                    { id: 'weather', visible: true, span: 5 },
                    { id: 'search', visible: true, span: 12 },
                    { id: 'bookmarks', visible: true, span: 8 },
                    { id: 'workspace', visible: true, span: 4 },
                  ],
            },
          },
          // Keep Workspace overview independent from persistent QA-account preferences.
          workspaceDashboard: {
            version: 1,
            widgets: [
              { id: 'bookmarks', visible: true, span: 3 },
              { id: 'pending-todos', visible: true, span: 3 },
              { id: 'completed-todos', visible: true, span: 3 },
              { id: 'notes', visible: true, span: 3 },
              { id: 'cloudflare-analytics', visible: false, span: 6 },
            ],
          },
        },
      }
    }
    const patched = Array.isArray(payload) ? payload.map(patchRow) : patchRow(payload)
    await route.fulfill({ response, body: JSON.stringify(patched) })
  })
}

for (const densityCase of bookmarkDensityCases) {
  test(`bookmark density: ${densityCase.count} items at ${densityCase.viewport.width}px`, async ({ page }, testInfo) => {
    const { count, viewport } = densityCase
    await page.setViewportSize(viewport)
    await mockBookmarkCollection(page, count)
    await stabilizePage(page)

    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const homeCards = page.locator('.shortcut-card')
    const expectedHomeCount = Math.min(count, 8)
    await expect(homeCards).toHaveCount(expectedHomeCount, { timeout: 20_000 })

    const homeMetrics = await page.locator('.shortcut-grid').evaluate((element) => {
      const grid = element as HTMLElement
      const cards = Array.from(grid.querySelectorAll<HTMLElement>('.shortcut-card'))
      const bounds = cards.map((card) => {
        const rect = card.getBoundingClientRect()
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
      })
      return {
        scrollWidth: grid.scrollWidth,
        clientWidth: grid.clientWidth,
        columns: getComputedStyle(grid).gridTemplateColumns,
        cardBounds: bounds,
        cardHeights: bounds.map((rect) => rect.bottom - rect.top),
      }
    })

    expect(homeMetrics.scrollWidth, 'Home shortcut grid should not overflow its own container.')
      .toBeLessThanOrEqual(homeMetrics.clientWidth + 1)
    expect(Math.max(...homeMetrics.cardHeights) - Math.min(...homeMetrics.cardHeights), 'Home shortcut tiles should share one consistent height.').toBeLessThanOrEqual(1)
    if (count === 5 && viewport.width >= 1440) {
      const firstRowTop = homeMetrics.cardBounds[0]?.top
      const firstRowCount = homeMetrics.cardBounds.filter((bounds) => Math.abs(bounds.top - firstRowTop) < 2).length
      expect(firstRowCount, 'Five desktop shortcuts should share one balanced row.').toBe(5)
    }
    await page.screenshot({
      path: testInfo.outputPath(`home-bookmarks-${count}-${viewport.width}.png`),
      fullPage: true,
      animations: 'disabled',
    })

    await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
    const workspaceCards = page.locator('.bookmark-managed-item')
    await expect(workspaceCards).toHaveCount(count, { timeout: 20_000 })

    const workspaceMetrics = await page.locator('.bookmark-managed-list').evaluate((element) => {
      const list = element as HTMLElement
      const cards = Array.from(list.querySelectorAll<HTMLElement>('.bookmark-managed-item'))
      const bounds = cards.map((card) => {
        const rect = card.getBoundingClientRect()
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
      })
      return {
        scrollWidth: list.scrollWidth,
        clientWidth: list.clientWidth,
        scrollHeight: list.scrollHeight,
        clientHeight: list.clientHeight,
        columns: getComputedStyle(list).gridTemplateColumns,
        cardBounds: bounds,
        cardHeights: bounds.map((rect) => rect.bottom - rect.top),
      }
    })

    expect(workspaceMetrics.scrollWidth, 'Workspace bookmark collection should not overflow horizontally.')
      .toBeLessThanOrEqual(workspaceMetrics.clientWidth + 1)
    expect(Math.max(...workspaceMetrics.cardHeights) - Math.min(...workspaceMetrics.cardHeights), 'Workspace bookmark tiles should share one consistent height.').toBeLessThanOrEqual(1)
    if (count === 20) {
      expect(workspaceMetrics.scrollHeight, 'Long bookmark collections should be scrollable inside their list region.')
        .toBeGreaterThan(workspaceMetrics.clientHeight)
    }

    await testInfo.attach('bookmark-density-layout', {
      body: Buffer.from(JSON.stringify({
        count,
        viewport,
        home: homeMetrics,
        workspace: workspaceMetrics,
      }, null, 2)),
      contentType: 'application/json',
    })
    await page.screenshot({
      path: testInfo.outputPath(`workspace-bookmarks-${count}-${viewport.width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  })
}




test('Workspace bookmark cards scroll by wheel while dragging is limited to the handle', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockBookmarkCollection(page, 20)
  await stabilizePage(page)
  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })

  const list = page.locator('.bookmark-managed-list')
  const firstCard = list.locator('.bookmark-managed-item').first()
  await expect(list.locator('.bookmark-managed-item')).toHaveCount(20, { timeout: 20_000 })
  await expect(firstCard).not.toHaveAttribute('draggable', 'true')
  await expect(firstCard.locator('.drag-handle')).toHaveAttribute('draggable', 'true')

  const canScroll = await list.evaluate((element) => {
    const container = element as HTMLElement
    return container.scrollHeight > container.clientHeight
  })
  expect(canScroll, 'The bookmark list fixture should create a scrollable collection.').toBe(true)

  const content = firstCard.locator('.managed-main')
  const bounds = await content.boundingBox()
  expect(bounds, 'The bookmark card content should be visible for a wheel-scroll interaction.').not.toBeNull()
  if (!bounds) throw new Error('Bookmark card content has no visible bounds.')

  await page.mouse.move(bounds.x + Math.min(bounds.width / 2, 100), bounds.y + bounds.height / 2)
  await page.mouse.wheel(0, 480)
  await expect.poll(() => list.evaluate((element) => (element as HTMLElement).scrollTop))
    .toBeGreaterThan(0)
})


test('Workspace wheel scrolling chains from bookmark cards and todo priority selects to the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockBookmarkCollection(page, 20)

  const todos = Array.from({ length: 14 }, (_, index) => ({
    id: `qa-wheel-todo-${index + 1}`,
    title: `Wheel scroll test task ${index + 1}`,
    is_completed: false,
    priority: 'normal',
    due_at: null,
  }))
  await page.route('**/rest/v1/todos*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue()
      return
    }
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-range': `0-${todos.length - 1}/${todos.length}`,
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Content-Range, Preference-Applied',
      },
      body: JSON.stringify(todos),
    })
  })

  await stabilizePage(page)
  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })

  const bookmarkList = page.locator('.bookmark-managed-list')
  await expect(bookmarkList.locator('.bookmark-managed-item')).toHaveCount(20, { timeout: 20_000 })
  await bookmarkList.evaluate((element) => {
    const list = element as HTMLElement
    list.scrollTop = list.scrollHeight
  })
  const lastBookmarkContent = bookmarkList.locator('.bookmark-managed-item .managed-main').last()
  const bookmarkBounds = await lastBookmarkContent.boundingBox()
  expect(bookmarkBounds, 'The final bookmark card should be visible at the list boundary.').not.toBeNull()
  if (!bookmarkBounds) throw new Error('Final bookmark card content has no visible bounds.')

  await page.evaluate(() => window.scrollTo(0, 0))
  const pageBeforeBookmarkWheel = await page.evaluate(() => window.scrollY)
  await page.mouse.move(bookmarkBounds.x + Math.min(bookmarkBounds.width / 2, 100), bookmarkBounds.y + bookmarkBounds.height / 2)
  await page.mouse.wheel(0, 420)
  await expect.poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(pageBeforeBookmarkWheel)

  const todoList = page.locator('.todo-panel .managed-list')
  await expect(todoList.locator('.todo-priority-select')).toHaveCount(todos.length)
  await todoList.evaluate((element) => {
    const list = element as HTMLElement
    list.scrollTop = list.scrollHeight
  })
  const lastTodoSelect = todoList.locator('.todo-priority-select').last()
  const selectBounds = await lastTodoSelect.boundingBox()
  expect(selectBounds, 'The final todo priority dropdown should be visible at the list boundary.').not.toBeNull()
  if (!selectBounds) throw new Error('Final todo priority select has no visible bounds.')

  await page.evaluate(() => window.scrollTo(0, 0))
  const pageBeforeSelectWheel = await page.evaluate(() => window.scrollY)
  await page.mouse.move(selectBounds.x + selectBounds.width / 2, selectBounds.y + selectBounds.height / 2)
  await page.mouse.wheel(0, 420)
  await expect.poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(pageBeforeSelectWheel)
})

for (const layoutCase of [
  { id: 'desktop-1440', width: 1440, height: 900, expectedFrameWidth: 1368 },
  { id: 'wide-2560', width: 2560, height: 1440, expectedFrameWidth: 1680 },
]) {
  test(`adaptive page frame: ${layoutCase.id}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: layoutCase.width, height: layoutCase.height })
    await mockBookmarkCollection(page, 8)
    await stabilizePage(page)
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.shortcut-card')).toHaveCount(8, { timeout: 20_000 })

    const metrics = await page.evaluate(() => {
      const frame = document.querySelector<HTMLElement>('.main-content')
      const header = document.querySelector<HTMLElement>('.topbar')
      return {
        frameWidth: frame?.getBoundingClientRect().width ?? 0,
        headerWidth: header?.getBoundingClientRect().width ?? 0,
        documentScrollWidth: document.documentElement.scrollWidth,
      }
    })

    expect(metrics.frameWidth).toBeCloseTo(layoutCase.expectedFrameWidth, 0)
    expect(metrics.headerWidth).toBeCloseTo(layoutCase.expectedFrameWidth, 0)
    expect(metrics.documentScrollWidth).toBeLessThanOrEqual(layoutCase.width)

    await page.screenshot({
      path: testInfo.outputPath(`home-${layoutCase.id}-adaptive-frame.png`),
      fullPage: true,
      animations: 'disabled',
    })

    if (layoutCase.id === 'wide-2560') {
      await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.bookmark-managed-item')).toHaveCount(8, { timeout: 20_000 })
      await page.screenshot({
        path: testInfo.outputPath('workspace-wide-2560-adaptive-frame.png'),
        fullPage: true,
        animations: 'disabled',
      })
    }

    await testInfo.attach('adaptive-frame-metrics', {
      body: Buffer.from(JSON.stringify({ ...layoutCase, ...metrics }, null, 2)),
      contentType: 'application/json',
    })
  })
}


async function saveHomeDensity(page: Page, density: 'comfortable' | 'compact') {
  const dialog = page.getByRole('dialog')
  if (!(await dialog.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: '自定义主页' }).click()
  }
  await expect(dialog).toBeVisible()
  await page.locator('.editor-options select').selectOption(density)
  await page.getByRole('button', { name: /保存布局/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.home-view')).toHaveClass(new RegExp(`density-${density}`))
  await expect(page.locator('.home-feedback')).toContainText('主页布局已保存。')
}

test('home layout density persists after refresh and is restored', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const home = page.locator('.home-view')
  await expect(home).toBeVisible()

  const originalClass = await home.getAttribute('class') || ''
  const originalDensity = originalClass.includes('density-compact') ? 'compact' : 'comfortable'
  const changedDensity = originalDensity === 'compact' ? 'comfortable' : 'compact'
  let saveAttempted = false

  try {
    await page.getByRole('button', { name: '自定义主页' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.locator('.editor-options select').selectOption(changedDensity)
    saveAttempted = true
    await page.getByRole('button', { name: /保存布局/ }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(home).toHaveClass(new RegExp(`density-${changedDensity}`))
    await expect(page.locator('.home-feedback')).toContainText('主页布局已保存。')

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('.home-view')).toHaveClass(new RegExp(`density-${changedDensity}`))
    await testInfo.attach('home-layout-persistence', {
      body: Buffer.from(JSON.stringify({ originalDensity, persistedDensity: changedDensity })),
      contentType: 'application/json',
    })
  } finally {
    if (saveAttempted) {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await saveHomeDensity(page, originalDensity)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.locator('.home-view')).toHaveClass(new RegExp(`density-${originalDensity}`))
    }
  }
})

test('settings theme persists after refresh and is restored', async ({ page }, testInfo) => {
  await page.goto('/settings', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true')
  await page.getByRole('button', { name: /外观与壁纸/ }).click()
  const themeSelect = page.getByLabel('主题')
  await expect(themeSelect).toBeVisible()

  const originalTheme = await themeSelect.inputValue()
  const changedTheme = originalTheme === 'light' ? 'dark' : 'light'
  let saveAttempted = false

  async function saveTheme(theme: string) {
    await themeSelect.selectOption(theme)
    saveAttempted = true
    await page.locator('.settings-actions').getByRole('button', { name: /保存设置/ }).click()
    await expect(page.locator('.settings-actions').getByRole('button', { name: /保存设置/ })).toBeEnabled()
    await expect(page.locator('.form-success').filter({ hasText: '设置已保存' })).toBeVisible()
  }

  try {
    await saveTheme(changedTheme)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true')
    await page.getByRole('button', { name: /外观与壁纸/ }).click()
    await expect(page.getByLabel('主题')).toHaveValue(changedTheme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', changedTheme === 'system' ? 'dark' : changedTheme)
    await testInfo.attach('settings-theme-persistence', {
      body: Buffer.from(JSON.stringify({ originalTheme, persistedTheme: changedTheme })),
      contentType: 'application/json',
    })
  } finally {
    if (saveAttempted) {
      await page.goto('/settings', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true')
      await page.getByRole('button', { name: /外观与壁纸/ }).click()
      const restoreSelect = page.getByLabel('主题')
      await expect(restoreSelect).toBeVisible()
      await restoreSelect.selectOption(originalTheme)
      await page.locator('.settings-actions').getByRole('button', { name: /保存设置/ }).click()
      await expect(page.locator('.form-success').filter({ hasText: '设置已保存' })).toBeVisible()
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true')
      await page.getByRole('button', { name: /外观与壁纸/ }).click()
      await expect(page.getByLabel('主题')).toHaveValue(originalTheme)
      if (originalTheme === 'system') {
        await expect(page.locator('html')).toHaveAttribute('data-theme', /^(dark|light)$/)
      } else {
        await expect(page.locator('html')).toHaveAttribute('data-theme', originalTheme)
      }
    }
  }
})


async function expectHomeWidgetGalleryReady(page: Page) {
  await expect(page.locator('.hero-card')).toBeVisible()
  await expect(page.locator('.weather-card')).toBeVisible()
  await expect(page.locator('.search-panel')).toBeVisible()
  await expect(page.locator('.shortcut-card').first()).toBeVisible()
  await expect(page.locator('.workspace-teaser')).toBeVisible()
}

test('Virtual QA is running against the exact Cloudflare Pages commit', async ({ page }) => {
  const expectedSha = process.env.EXPECTED_PREVIEW_SHA
  test.skip(!expectedSha, 'A commit-pinned preview SHA is supplied by the GitHub Actions workflow.')

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('meta[name="alaxee-build-sha"]'))
    .toHaveAttribute('content', expectedSha!)
})



test('primary Home widgets fill their 12-column row across visual directions and wide screens', async ({ page }) => {
  await stabilizePage(page)
  await mockBookmarkCollection(page, 5)
  await mockBalancedDashboardLayout(page)

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 2560, height: 1440 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expectHomeWidgetGalleryReady(page)

    // Keep geometry probes independent from entrance transforms and font loading.
    await page.evaluate(() => document.fonts.ready)
    await page.addStyleTag({
      content: '.home-widget.widget-hero, .home-widget.widget-weather { animation: none !important; transition: none !important; }',
    })
    const waitForLayoutRefresh = () => page.evaluate(() => new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    }))
    await waitForLayoutRefresh()

    // Stop a late initial preference restore from replacing these visual probes.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('alaxee:appearance-load-superseded'))
    })

    for (const preset of ['nebula', 'abyss', 'ember', 'moonlit'] as const) {
      await page.evaluate((id) => { document.documentElement.dataset.visualPreset = id }, preset)
      await waitForLayoutRefresh()
      const metrics = await page.evaluate(() => {
        const grid = document.querySelector<HTMLElement>('.home-layout-grid')
        const hero = document.querySelector<HTMLElement>('.home-widget.widget-hero')
        const weather = document.querySelector<HTMLElement>('.home-widget.widget-weather')
        if (!grid || !hero || !weather) return null
        const gridRect = grid.getBoundingClientRect()
        const heroRect = hero.getBoundingClientRect()
        const weatherRect = weather.getBoundingClientRect()
        return {
          gridWidth: gridRect.width,
          heroWidth: heroRect.width,
          weatherWidth: weatherRect.width,
          leftGap: heroRect.left - gridRect.left,
          rightGap: gridRect.right - weatherRect.right,
          rowDelta: Math.abs(heroRect.top - weatherRect.top),
          documentScrollWidth: document.documentElement.scrollWidth,
        }
      })

      expect(metrics, 'Hero and Weather should both be present in the primary Home row.')
        .not.toBeNull()
      expect(metrics!.rowDelta, `${preset} should keep Hero and Weather on the same desktop row.`)
        .toBeLessThanOrEqual(2)
      expect(Math.abs(metrics!.leftGap), `${preset} Hero should start at the grid edge.`)
        .toBeLessThanOrEqual(2)
      expect(Math.abs(metrics!.rightGap), `${preset} Weather should finish at the grid edge.`)
        .toBeLessThanOrEqual(2)
      expect(metrics!.heroWidth, `${preset} Hero should retain the wider 7-column share over Weather's 5-column share.`)
        .toBeGreaterThan(metrics!.weatherWidth * 1.35)
      expect(metrics!.documentScrollWidth, 'The primary row must not cause horizontal overflow.')
        .toBeLessThanOrEqual(viewport.width + 1)
    }
  }
})

test('settings preview is not overwritten by an older app-shell appearance request', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await stabilizePage(page)

  let delayedAppSettingsRequest = false
  await page.route('**/rest/v1/user_settings?*', async (route) => {
    if (route.request().method() === 'GET' && !delayedAppSettingsRequest) {
      delayedAppSettingsRequest = true
      await new Promise((resolve) => setTimeout(resolve, 1400))
    }
    await route.continue()
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect.poll(() => delayedAppSettingsRequest).toBe(true)
  await expect(page.locator('.home-view')).toBeVisible()
  await page.getByRole('link', { name: '设置' }).click()
  await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true')
  await page.getByRole('button', { name: /外观与壁纸/ }).click()

  await page.locator('.visual-preset-card').filter({ hasText: '暮光熔金' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-visual-preset', 'ember')

  // Let the deliberately delayed shell request finish; it must not restore stale settings.
  await page.waitForTimeout(1500)
  await expect(page.locator('html')).toHaveAttribute('data-visual-preset', 'ember')
})

test('visual preset and motion gallery captures deterministic candidates', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.setFixedTime(new Date('2026-11-01T12:00:00+09:00'))
  await mockBookmarkCollection(page, 5)
  await stabilizePage(page)
  await page.goto('/settings', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true', { timeout: 20_000 })
  await page.getByRole('button', { name: /外观与壁纸/ }).click()

  const themeSelect = page.getByLabel('主题')
  const originalTheme = await themeSelect.inputValue()
  let darkThemeSaved = false
  const captures: Array<{ kind: string; id: string; viewport: string }> = []
  const presets = [
    { id: 'nebula', name: '星云漫游' },
    { id: 'abyss', name: '深海潮汐' },
    { id: 'ember', name: '暮光熔金' },
    { id: 'moonlit', name: '月雾庭园' },
  ] as const
  const motions = ['full', 'subtle', 'off'] as const

  try {
    // Keep the gallery comparable: all preset candidates use the same dark base.
    if (originalTheme !== 'dark') {
      await themeSelect.selectOption('dark')
      await page.locator('.settings-actions').getByRole('button', { name: /保存设置/ }).click()
      await expect(page.locator('.form-success').filter({ hasText: '设置已保存' })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      darkThemeSaved = true
    }

    // The picker exposes exactly four current directions. Legacy IDs remain
    // compatibility inputs, not additional selectable themes.
    const presetCards = page.locator('.visual-preset-card')
    await expect(presetCards).toHaveCount(4)
    await expect(page.locator('.legacy-visual-presets')).toHaveCount(0)

    // Exercise every real Settings control while the page is mounted only once.
    const paletteSignatures: string[] = []
    for (const preset of presets) {
      const presetCard = presetCards.filter({ hasText: preset.name })
      await presetCard.click()
      await expect(page.locator('html')).toHaveAttribute('data-visual-preset', preset.id)
      await expect(presetCard).toHaveAttribute('aria-pressed', 'true')
      await expect(presetCard.locator(`.preset-art-${preset.id}`)).toBeVisible()
      const paletteValues = await page.locator('html').evaluate((element) => {
        const style = getComputedStyle(element)
        return ['--preset-glow-a', '--preset-glow-b', '--preset-glow-c']
          .map((token) => style.getPropertyValue(token).trim())
      })
      expect(paletteValues.every(Boolean), `${preset.id} must resolve all of its palette tokens.`).toBe(true)
      paletteSignatures.push(paletteValues.join('|'))
    }
    expect(new Set(paletteSignatures).size, 'All four selectable themes must have distinct palettes.')
      .toBe(presets.length)
    for (const motion of motions) {
      await page.getByLabel('动态效果').selectOption(motion)
      await expect(page.locator('html')).toHaveAttribute('data-motion', motion)
    }

    // One SPA navigation is enough. The remaining captures switch the same
    // root data attributes the settings controls own, avoiding repeated auth
    // and profile/settings fetches that make screenshot collection flaky.
    await page.getByRole('link', { name: '开始' }).click()
    await expect(page.locator('.home-view')).toBeVisible()
    await expectHomeWidgetGalleryReady(page)
    // The previous theme-specific Editorial Canvas surface is no longer part
    // of the four-direction glass system; atmosphere is checked below instead.
    await page.evaluate(() => { document.documentElement.dataset.visualPreset = 'nebula' })

    // The Settings page already supersedes the app-shell request on mount.
    // Repeat the cancellation after navigation so no late initial restore can
    // overwrite the deterministic gallery's root-attribute probes.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('alaxee:appearance-load-superseded'))
    })

    const atmosphereSignatures: string[] = []
    for (const preset of presets) {
      await page.evaluate((id) => { document.documentElement.dataset.visualPreset = id }, preset.id)
      await expect(page.locator('html')).toHaveAttribute('data-visual-preset', preset.id)
      for (const viewport of [
        { id: 'desktop-1440', width: 1440, height: 900 },
        { id: 'mobile-390', width: 390, height: 844 },
      ]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height })
        await page.waitForTimeout(150)

        if (viewport.id === 'desktop-1440') {
          const atmosphere = await page.locator('.ambient-backdrop').evaluate((element) => ({
            before: getComputedStyle(element, '::before').backgroundImage,
            after: getComputedStyle(element, '::after').backgroundImage,
          }))
          expect(atmosphere.before, `${preset.id} must render its ambient backdrop.`).not.toBe('none')
          expect(atmosphere.after, `${preset.id} must render its atmospheric detail layer.`).not.toBe('none')
          atmosphereSignatures.push(`${atmosphere.before}|${atmosphere.after}`)
        }

        await page.screenshot({
          path: testInfo.outputPath(`preset-${preset.id}-${viewport.id}.png`),
          fullPage: true,
          animations: 'disabled',
        })
        captures.push({ kind: 'preset', id: preset.id, viewport: viewport.id })
      }
    }

    expect(new Set(atmosphereSignatures).size, 'Each theme must render a distinct background atmosphere.')
      .toBe(presets.length)

    // Motion assertions target the Nebula Drift atmosphere.
    await page.evaluate(() => { document.documentElement.dataset.visualPreset = 'nebula' })

    const motionMetrics: Array<Record<string, string | boolean>> = []
    for (const motion of motions) {
      await page.evaluate((value) => { document.documentElement.dataset.motion = value }, motion)
      await expect(page.locator('html')).toHaveAttribute('data-motion', motion)
      const metrics = await page.evaluate(() => {
        const root = document.documentElement
        const widget = document.querySelector<HTMLElement>('.home-widget')
        const backdrop = document.querySelector<HTMLElement>('.ambient-backdrop')
        if (!widget || !backdrop) throw new Error('Motion probe elements are missing.')
        const widgetStyle = getComputedStyle(widget)
        const backdropBefore = getComputedStyle(backdrop, '::before')
        const backdropAfter = getComputedStyle(backdrop, '::after')
        return {
          selectedMotion: root.dataset.motion || '',
          reducedMotionMedia: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          widgetAnimationName: widgetStyle.animationName,
          widgetAnimationDuration: widgetStyle.animationDuration,
          backdropBeforeAnimationName: backdropBefore.animationName,
          backdropBeforeAnimationDuration: backdropBefore.animationDuration,
          backdropAfterAnimationName: backdropAfter.animationName,
          backdropAfterAnimationDuration: backdropAfter.animationDuration,
          backdropAfterOpacity: backdropAfter.opacity,
        }
      })
      expect(metrics.selectedMotion).toBe(motion)
      expect(metrics.reducedMotionMedia).toBe(false)
      if (motion === 'full') {
        expect(metrics.widgetAnimationName).not.toBe('none')
        expect(metrics.backdropAfterAnimationName).toBe('nebula-drift')
      } else if (motion === 'subtle') {
        expect(metrics.widgetAnimationDuration).toBe('0.35s')
        expect(metrics.backdropAfterAnimationDuration).toBe('104s')
      } else {
        expect(metrics.widgetAnimationName).toBe('none')
        expect(metrics.backdropAfterAnimationName).toBe('none')
      }

      await page.screenshot({
        path: testInfo.outputPath(`motion-${motion}-desktop-1440.png`),
        fullPage: true,
        animations: 'disabled',
      })
      motionMetrics.push(metrics)
      captures.push({ kind: 'motion', id: motion, viewport: 'desktop-1440' })
    }

    // Capture Moonlit Garden with the independent light base theme too.
    await page.evaluate(() => {
      const root = document.documentElement
      root.dataset.visualPreset = 'moonlit'
      root.dataset.theme = 'light'
      root.dataset.motion = 'off'
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(120)
    await page.screenshot({
      path: testInfo.outputPath('preset-moonlit-light-desktop-1440.png'),
      fullPage: true,
      animations: 'disabled',
    })
    captures.push({ kind: 'preset-light', id: 'moonlit', viewport: 'desktop-1440' })

    await testInfo.attach('motion-runtime-metrics', {
      body: Buffer.from(JSON.stringify(motionMetrics, null, 2)),
      contentType: 'application/json',
    })

    await testInfo.attach('visual-candidate-gallery-manifest', {
      body: Buffer.from(JSON.stringify({
        baseTheme: 'dark',
        frozenTime: '2026-11-01T12:00:00+09:00',
        bookmarkFixtureCount: 5,
        captures,
        note: 'Diagnostic gallery only; not an approved screenshot baseline.',
      }, null, 2)),
      contentType: 'application/json',
    })
  } finally {
    if (darkThemeSaved) {
      await page.goto('/settings', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true', { timeout: 20_000 })
      await page.getByRole('button', { name: /外观与壁纸/ }).click()
      await page.getByLabel('主题').selectOption(originalTheme)
      await page.locator('.settings-actions').getByRole('button', { name: /保存设置/ }).click()
      await expect(page.locator('.form-success').filter({ hasText: '设置已保存' })).toBeVisible()
    }
  }
})

test('OS reduced-motion preference overrides the selected full-motion preset', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockBookmarkCollection(page, 5)
  await stabilizePage(page)
  await page.goto('/settings', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.settings-view')).toHaveAttribute('data-settings-ready', 'true')
  await page.getByRole('button', { name: /外观与壁纸/ }).click()
  await page.locator('.visual-preset-card').filter({ hasText: '星云漫游' }).click()
  await page.getByLabel('动态效果').selectOption('full')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')

  await page.getByRole('link', { name: '开始' }).click()
  await expectHomeWidgetGalleryReady(page)

  const metrics = await page.evaluate(() => {
    const widget = document.querySelector<HTMLElement>('.home-widget')
    const backdrop = document.querySelector<HTMLElement>('.ambient-backdrop')
    if (!widget || !backdrop) throw new Error('Reduced-motion probe elements are missing.')
    const widgetStyle = getComputedStyle(widget)
    const backdropAfter = getComputedStyle(backdrop, '::after')
    return {
      prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      widgetAnimationDurationSeconds: Number.parseFloat(widgetStyle.animationDuration),
      widgetIterationCount: widgetStyle.animationIterationCount,
      backdropAnimationDurationSeconds: Number.parseFloat(backdropAfter.animationDuration),
      backdropIterationCount: backdropAfter.animationIterationCount,
    }
  })

  expect(metrics.prefersReducedMotion).toBe(true)
  expect(metrics.widgetAnimationDurationSeconds).toBeLessThanOrEqual(0.00001)
  expect(metrics.backdropAnimationDurationSeconds).toBeLessThanOrEqual(0.00001)
  expect(metrics.widgetIterationCount).toBe('1')
  expect(metrics.backdropIterationCount).toBe('1')
})


test('Home search is focused after authenticated startup hydration', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('textbox', { name: '搜索网页或输入网址' })

  await expect(page.locator('html')).toHaveAttribute('data-app-startup-ready', 'true')
  await expect(page.locator('html')).toHaveAttribute('data-home-startup-ready', 'true')
  await expect(page.locator('.account-trigger')).toBeVisible()
  await expect(page.locator('.home-widget.widget-search .search-panel')).toBeVisible()
  await expect(search).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('data-home-search-startup-focus-used', 'true')
})
