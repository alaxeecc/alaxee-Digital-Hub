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

test('narrow mobile navigation keeps each label on one line', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await mockExperienceBaselineFixture(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.top-nav')).toBeVisible()

  await expect(page.locator('.customize-button')).toBeVisible()
  const metrics = await page.locator('.top-nav').evaluate((element) => {
    const nav = element as HTMLElement
    const countTextLines = (node: Node) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return range.getClientRects().length
    }
    const customizeButton = document.querySelector<HTMLElement>('.customize-button')
    if (!customizeButton) throw new Error('Home customize action is missing.')
    const customizeLabel = Array.from(customizeButton.childNodes).find(
      (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()),
    )
    if (!customizeLabel) throw new Error('Home customize action label is missing.')
    return {
      clientWidth: nav.clientWidth,
      scrollWidth: nav.scrollWidth,
      overflowX: getComputedStyle(nav).overflowX,
      items: Array.from(nav.querySelectorAll<HTMLElement>('.nav-link')).map((item) => {
        const label = item.querySelector('span')
        return {
          label: item.innerText.trim(),
          whiteSpace: getComputedStyle(item).whiteSpace,
          flexShrink: getComputedStyle(item).flexShrink,
          height: item.getBoundingClientRect().height,
          labelLines: label ? countTextLines(label) : 0,
        }
      }),
      customizeLabelLines: countTextLines(customizeLabel),
      customizeWhiteSpace: getComputedStyle(customizeButton).whiteSpace,
      customizeFlexShrink: getComputedStyle(customizeButton).flexShrink,
    }
  })

  expect(metrics.items.length, 'The mobile navigation should retain its available destinations.').toBeGreaterThan(0)
  expect(metrics.overflowX, 'The navigation rail should allow horizontal scrolling when needed.').toMatch(/auto|scroll/)
  for (const item of metrics.items) {
    expect(item.whiteSpace, item.label).toBe('nowrap')
    expect(item.flexShrink, item.label).toBe('0')
    expect(item.height, item.label).toBeGreaterThanOrEqual(32)
    expect(item.labelLines, item.label).toBe(1)
  }
  expect(metrics.customizeWhiteSpace, 'The Home editor action must not wrap.').toBe('nowrap')
  expect(metrics.customizeFlexShrink, 'The Home editor action must retain its natural width.').toBe('0')
  expect(metrics.customizeLabelLines, 'The Home editor action label must stay on one line.').toBe(1)
})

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
      await mockExperienceBaselineFixture(page)
      await page.goto(routeInfo.path, { waitUntil: 'domcontentloaded' })
      await expect(page.locator(routeInfo.selector)).toBeVisible()

      if (routeInfo.id === 'workspace') {
        await expect(page.locator('.workspace-overview')).toBeVisible()
        await expect(page.locator('.bookmark-managed-item')).toHaveCount(12)
        await expect(page.locator('.todo-panel .todo-row')).toHaveCount(5)
        await expect(page.locator('.notes-panel .note-item')).toHaveCount(5)

        if (viewport.width <= 760) {
          const listMetrics = await page.locator(
            '.bookmark-managed-list, .todo-panel .managed-list, .notes-panel .notes-list',
          ).evaluateAll((elements) => elements.map((element) => {
            const list = element as HTMLElement
            const style = getComputedStyle(list)
            return {
              className: list.className,
              scrollHeight: list.scrollHeight,
              clientHeight: list.clientHeight,
              maxHeight: style.maxHeight,
              overflowY: style.overflowY,
            }
          }))
          expect(listMetrics).toHaveLength(3)
          for (const list of listMetrics) {
            expect(list.maxHeight, list.className).toBe('none')
            expect(list.overflowY, list.className).toBe('visible')
            expect(list.scrollHeight, list.className).toBeLessThanOrEqual(list.clientHeight + 1)
          }
        }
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

test('startup shell stays visible while an expired session is restored', async ({ page }, testInfo) => {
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
  const startup = page.locator('.app-startup')
  await expect(startup).toBeVisible()
  await expect(page.getByRole('heading', { name: '正在恢复你的工作空间' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('startup-session-restoring.png') })

  await expect(startup).toHaveCount(0, { timeout: 20_000 })
  await expect(page.locator('.home-view')).toBeVisible()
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
  await page.goto('/workspace', { waitUntil: 'domcontentloaded' })
  const overview = page.locator('.workspace-overview')
  await expect(overview).toBeVisible()
  const originalOrder = await overview.locator('.workspace-stat').evaluateAll((elements) =>
    elements.map((element) => element.querySelector('span')?.textContent?.trim() || ''),
  )
  await expect(overview.locator('.workspace-stat')).toHaveCount(4)

  await page.getByRole('button', { name: '自定义概览' }).click()
  const editor = page.getByRole('region', { name: '自定义工作台概览' })
  await expect(editor).toBeVisible()

  const notesOption = editor.locator('.workspace-dashboard-option').filter({ hasText: '最近笔记' })
  await notesOption.getByRole('checkbox').uncheck()
  await notesOption.getByRole('combobox').selectOption('6')
  await notesOption.getByRole('button', { name: '上移概览卡片：最近笔记' }).click()

  // Edits remain isolated in the draft until the user presses Save.
  await expect(overview.locator('.workspace-stat')).toHaveCount(4)
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(overview.locator('.workspace-stat')).toHaveCount(4)
  const restoredOrder = await overview.locator('.workspace-stat').evaluateAll((elements) =>
    elements.map((element) => element.querySelector('span')?.textContent?.trim() || ''),
  )
  expect(restoredOrder).toEqual(originalOrder)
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
  const titles = [
    'GitHub',
    'ChatGPT',
    'YouTube',
    'Bilibili',
    'Cloud Clipboard',
    'Short URL Console',
    'Design Reference Library',
    'Personal Dashboard',
    'Documentation Archive',
    'Image Workspace',
    'Status Monitor',
    'Long Research Collection',
  ]
  const icons = ['⌘', '✦', '▶', '哔', '▣', '↗', '◈', '⌂', '≡', '▧', '◉', '⌕']
  const categories = ['Development', 'AI', 'Media', 'Entertainment', 'Tools', 'Tools', 'Design', 'Workspace', 'Reading', 'Creative', 'Monitoring', 'Reading']
  return Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(2, '0')
    return {
      id: `qa-bookmark-${number}`,
      title: titles[index] || `QA Shortcut ${number}`,
      url: `https://example.com/qa/${number}`,
      icon: icons[index] || String((index % 9) + 1),
      category: categories[index] || 'Other',
      is_public: index % 4 === 0,
      sort_order: index,
    }
  })
}

async function mockBookmarkCollection(page: Page, count: number) {
  const records = makeBookmarkFixture(count)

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
        'content-range': `0-${Math.max(0, count - 1)}/${count}`,
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Content-Range, Preference-Applied',
      },
      body: JSON.stringify(records),
    })
  })
}

async function mockExperienceBaselineFixture(page: Page) {
  // One frozen data set is shared by Home, Workspace and Settings screenshots.
  // All intercepted responses are read-only; no QA database rows are written.
  await page.clock.setFixedTime(new Date('2026-11-01T12:00:00+09:00'))
  await mockBookmarkCollection(page, 12)

  const todos = [
    { id: 'qa-baseline-todo-01', title: 'Review weekly priorities', is_completed: false, priority: 'high', due_at: '2026-11-01T18:00:00+09:00' },
    { id: 'qa-baseline-todo-02', title: 'Polish the Home search layout', is_completed: false, priority: 'normal', due_at: '2026-11-02T12:00:00+09:00' },
    { id: 'qa-baseline-todo-03', title: 'Collect visual references', is_completed: true, priority: 'low', due_at: null },
    { id: 'qa-baseline-todo-04', title: 'Check mobile navigation', is_completed: false, priority: 'high', due_at: null },
    { id: 'qa-baseline-todo-05', title: 'Write design review notes', is_completed: true, priority: 'normal', due_at: '2026-10-31T17:00:00+09:00' },
  ]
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

  const notes = [
    { id: 'qa-baseline-note-01', title: 'ALAXEE visual principles', content: 'Keep hierarchy clear. Let the content lead and use surface treatments only when they clarify structure.', is_pinned: true, updated_at: '2026-11-01T11:30:00+09:00' },
    { id: 'qa-baseline-note-02', title: 'Theme exploration', content: 'Compare paper, editorial and instrument-panel compositions with the same data and viewport.', is_pinned: false, updated_at: '2026-11-01T10:45:00+09:00' },
    { id: 'qa-baseline-note-03', title: 'Long-form reference notes', content: 'A deliberately longer note to test text wrapping, excerpt truncation and readable content density across cards and mobile widths.', is_pinned: false, updated_at: '2026-10-31T20:10:00+09:00' },
    { id: 'qa-baseline-note-04', title: 'Quick capture', content: 'Remember to compare focus, hover, pressed and disabled states.', is_pinned: false, updated_at: '2026-10-31T18:20:00+09:00' },
    { id: 'qa-baseline-note-05', title: 'Empty excerpt case', content: '', is_pinned: false, updated_at: '2026-10-30T09:00:00+09:00' },
  ]
  await page.route('**/rest/v1/notes*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue()
      return
    }
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-range': `0-${notes.length - 1}/${notes.length}`,
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Content-Range, Preference-Applied',
      },
      body: JSON.stringify(notes),
    })
  })

  await mockBalancedDashboardLayout(page)
  await stabilizePage(page)
}

async function mockBalancedDashboardLayout(page: Page) {
  // Keep visual screenshot runs independent from live user_settings latency and account preferences.
  const userSettingsFixture = {
    theme: 'dark',
    accent: '#7c9cff',
    search_provider: 'google',
    weather_city: 'Seoul',
    layout: {
      visual: {
        version: 1,
        preset: 'aurora',
        motion: 'off',
        wallpaperRef: null,
        wallpaperOverlay: 0.42,
        wallpaperBlur: 0,
      },
      workspaceDashboard: {
        version: 1,
        widgets: [
          { id: 'bookmarks', visible: true, span: 6 },
          { id: 'pending-todos', visible: true, span: 3 },
          { id: 'completed-todos', visible: true, span: 3 },
          { id: 'notes', visible: true, span: 6 },
          { id: 'cloudflare-analytics', visible: false, span: 6 },
        ],
      },
      version: 2,
      activeTemplate: 'balanced',
      layouts: {
        balanced: {
          version: 1,
          template: 'balanced',
          density: 'comfortable',
          widgets: [
            { id: 'hero', visible: true, span: 8 },
            { id: 'weather', visible: true, span: 4 },
            { id: 'search', visible: true, span: 12 },
            { id: 'bookmarks', visible: true, span: 12 },
            { id: 'workspace', visible: true, span: 12 },
          ],
        },
      },
    },
  }

  await page.route('**/rest/v1/user_settings?*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue()
      return
    }

    // PostgREST returns an object for .single() and an array for .maybeSingle().
    const accept = route.request().headers().accept || ''
    const body = accept.includes('application/vnd.pgrst.object+json')
      ? userSettingsFixture
      : [userSettingsFixture]

    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-range': '0-0/1',
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Content-Range, Preference-Applied',
      },
      body: JSON.stringify(body),
    })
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
      }
    })

    expect(homeMetrics.scrollWidth, 'Home shortcut grid should not overflow its own container.')
      .toBeLessThanOrEqual(homeMetrics.clientWidth + 1)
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
      }
    })

    expect(workspaceMetrics.scrollWidth, 'Workspace bookmark collection should not overflow horizontally.')
      .toBeLessThanOrEqual(workspaceMetrics.clientWidth + 1)
    if (count === 20 && viewport.width > 760) {
      expect(workspaceMetrics.scrollHeight, 'Long desktop bookmark collections should remain scrollable inside their list region.')
        .toBeGreaterThan(workspaceMetrics.clientHeight)
    }
    if (viewport.width <= 760) {
      expect(workspaceMetrics.scrollHeight, 'Mobile bookmark collections should expand into the page scroll flow.')
        .toBeLessThanOrEqual(workspaceMetrics.clientHeight + 1)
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
  { id: 'desktop-1440', width: 1440, height: 900, expectedFrameWidth: 1240 },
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

    // Stop a late initial preference restore from replacing these visual probes.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('alaxee:appearance-load-superseded'))
    })

    for (const preset of ['aurora', 'observatory', 'atelier'] as const) {
      await page.evaluate((id) => { document.documentElement.dataset.visualPreset = id }, preset)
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
      expect(metrics!.heroWidth, `${preset} Hero should retain the larger 8-column share.`)
        .toBeGreaterThan(metrics!.weatherWidth * 1.5)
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

  const legacyThemes = page.locator('.legacy-visual-presets')
  if (!await legacyThemes.evaluate((element) => (element as HTMLDetailsElement).open)) {
    await legacyThemes.locator('summary').click()
  }
  await legacyThemes.locator('.visual-preset-card').filter({ hasText: '曦光' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-visual-preset', 'solstice')

  // Let the deliberately delayed shell request finish; it must not restore stale settings.
  await page.waitForTimeout(1500)
  await expect(page.locator('html')).toHaveAttribute('data-visual-preset', 'solstice')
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
    { id: 'aurora', name: '极光漫游' },
    { id: 'solstice', name: '曦光' },
    { id: 'prism', name: '棱镜花园' },
    { id: 'nocturne', name: '深海夜航' },
    { id: 'observatory', name: '信号图谱' },
    { id: 'atelier', name: '编辑画布' },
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

    // Open the compatibility group once so legacy selections remain covered too.
    const legacyThemeDisclosure = page.locator('.legacy-visual-presets')
    if (!await legacyThemeDisclosure.evaluate((element) => (element as HTMLDetailsElement).open)) {
      await legacyThemeDisclosure.locator('summary').click()
    }

    // Exercise every real Settings control while the page is mounted only once.
    for (const preset of presets) {
      await page.locator('.visual-preset-card').filter({ hasText: preset.name }).click()
      await expect(page.locator('html')).toHaveAttribute('data-visual-preset', preset.id)
      if (preset.id === 'observatory') {
        await expect(page.locator('.observatory-routes')).toBeVisible()
        await expect(page.locator('.observatory-nodes')).toBeVisible()
      }
      if (preset.id === 'atelier') {
        await expect(page.locator('.atelier-columns')).toBeVisible()
      }
    }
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
    // The workspace teaser only exists on the homepage, so check its Editorial
    // Canvas surface after navigating here rather than while Settings is mounted.
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => { document.documentElement.dataset.visualPreset = 'atelier' })
    const editorialWorkspaceSurface = await page.locator('.workspace-teaser').evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(editorialWorkspaceSurface, 'Editorial Canvas must not use the full saturated vermilion workspace panel.')
      .not.toBe('rgb(225, 122, 90)')
    expect(editorialWorkspaceSurface).not.toBe('rgb(184, 78, 55)')
    await page.evaluate(() => { document.documentElement.dataset.visualPreset = 'aurora' })

    // The Settings page already supersedes the app-shell request on mount.
    // Repeat the cancellation after navigation so no late initial restore can
    // overwrite the deterministic gallery's root-attribute probes.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('alaxee:appearance-load-superseded'))
    })

    for (const preset of presets) {
      await page.evaluate((id) => { document.documentElement.dataset.visualPreset = id }, preset.id)
      await expect(page.locator('html')).toHaveAttribute('data-visual-preset', preset.id)
      for (const viewport of [
        { id: 'desktop-1440', width: 1440, height: 900 },
        { id: 'mobile-390', width: 390, height: 844 },
      ]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height })
        await page.waitForTimeout(150)

        if (viewport.id === 'desktop-1440' && (preset.id === 'observatory' || preset.id === 'atelier')) {
          const gridMetrics = await page.locator('.shortcut-widget .shortcut-grid').evaluate((element) => {
            const grid = element.getBoundingClientRect()
            const cards = Array.from(element.querySelectorAll<HTMLElement>('.shortcut-card'))
            const firstTop = cards[0]?.getBoundingClientRect().top ?? 0
            const firstRow = cards.map((card) => card.getBoundingClientRect())
              .filter((rect) => Math.abs(rect.top - firstTop) < 1)
            return {
              firstRowCount: firstRow.length,
              leftGap: firstRow.length ? Math.min(...firstRow.map((rect) => rect.left)) - grid.left : Number.POSITIVE_INFINITY,
              rightGap: firstRow.length ? grid.right - Math.max(...firstRow.map((rect) => rect.right)) : Number.POSITIVE_INFINITY,
            }
          })
          expect(gridMetrics.firstRowCount, 'The preview fixture should render shortcut cards.')
            .toBeGreaterThan(1)
          expect(gridMetrics.leftGap, 'The first shortcut row should align with the grid start.')
            .toBeLessThanOrEqual(3)
          expect(gridMetrics.rightGap, 'The final shortcut in the first row should use the available row width.')
            .toBeLessThanOrEqual(3)

          const annotationOverlaps = await page.evaluate((presetId) => {
            const annotationSelector = presetId === 'observatory'
              ? '.observatory-map-labels text'
              : '.atelier-type text'
            const protectedSelectors = [
              '.home-context',
              '.hero-card',
              '.weather-card',
              '.search-panel',
              '.shortcut-section',
              '.workspace-teaser',
            ]
            const protectedRects = protectedSelectors.flatMap((selector) =>
              Array.from(document.querySelectorAll<HTMLElement>(selector)).map((element) => ({
                selector,
                rect: element.getBoundingClientRect(),
              })),
            )
            return Array.from(document.querySelectorAll<SVGTextElement>(annotationSelector)).flatMap((label) => {
              const rect = label.getBoundingClientRect()
              return protectedRects
                .filter(({ rect: zone }) => rect.width > 0 && rect.height > 0
                  && rect.left < zone.right && rect.right > zone.left
                  && rect.top < zone.bottom && rect.bottom > zone.top)
                .map(({ selector }) => ({ text: label.textContent?.trim() || '', selector }))
            })
          }, preset.id)
          expect(annotationOverlaps, 'Decorative theme labels must not collide with live Home content.')
            .toEqual([])
        }

        await page.screenshot({
          path: testInfo.outputPath(`preset-${preset.id}-${viewport.id}.png`),
          fullPage: true,
          animations: 'disabled',
        })
        captures.push({ kind: 'preset', id: preset.id, viewport: viewport.id })
      }
    }

    // Motion assertions below target Aurora's animated ribbon, not the final gallery preset.
    await page.evaluate(() => { document.documentElement.dataset.visualPreset = 'aurora' })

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
        expect(metrics.backdropAfterAnimationName).toBe('alaxee-aurora-ribbon')
      } else if (motion === 'subtle') {
        expect(metrics.widgetAnimationDuration).toBe('0.35s')
        expect(metrics.backdropAfterAnimationDuration).toBe('92s')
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

    // Capture Atelier's light paper treatment as a separate variant too.
    await page.evaluate(() => {
      const root = document.documentElement
      root.dataset.visualPreset = 'atelier'
      root.dataset.theme = 'light'
      root.dataset.motion = 'off'
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(120)
    await page.screenshot({
      path: testInfo.outputPath('preset-atelier-light-desktop-1440.png'),
      fullPage: true,
      animations: 'disabled',
    })
    captures.push({ kind: 'preset-light', id: 'atelier', viewport: 'desktop-1440' })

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
  await page.locator('.visual-preset-card').filter({ hasText: '极光漫游' }).click()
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


const homePrototypeCss = [
  "/* Diagnostic-only Home prototype styles; never persisted to user preferences. */",
  ":root[data-home-prototype='board'] { color-scheme: light; --bg:#C8B9A6; --text:#2B2723; --muted:#6B6259; --faint:#71675D; --border:#71675D; --surface:#F5F0E6; --surface-strong:#D9CBB8; --accent:#B5483A; --accent-soft:rgba(181,72,58,.12); --alaxee-glass-surface:#F5F0E6; --alaxee-glass-surface-raised:#D9CBB8; --alaxee-glass-highlight:transparent; --alaxee-glass-border:#71675D; --alaxee-glass-shadow:3px 3px 0 rgba(43,39,35,.22); --alaxee-glass-shadow-hover:5px 5px 0 rgba(43,39,35,.26); --alaxee-glass-blur:none; --alaxee-glass-blur-secondary:none; --alaxee-glass-radius:3px; --alaxee-glass-radius-inner:2px; }",
  "html[data-home-prototype='board'] body, html[data-home-prototype='board'] #app .app-shell { background:#C8B9A6!important; color:#2B2723!important; }",
  "html[data-home-prototype='board'] .ambient-backdrop { display:none!important; }",
  "html[data-home-prototype='board'] #app .app-shell .topbar, html[data-home-prototype='board'] #app .app-shell .customize-button { background:#F5F0E6!important; color:#2B2723!important; border:1px solid #71675D!important; border-radius:2px!important; box-shadow:3px 3px 0 rgba(43,39,35,.22)!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='board'] #app .app-shell .home-context, html[data-home-prototype='board'] #app .app-shell .eyebrow { color:#6B6259!important; }",
  "html[data-home-prototype='board'] #app .app-shell .home-layout-grid { column-gap:14px!important; row-gap:14px!important; }",
  "@media (min-width:761px) { html[data-home-prototype='board'] #app .app-shell .home-layout-grid > .widget-hero { grid-column:span 7!important; } html[data-home-prototype='board'] #app .app-shell .home-layout-grid > .widget-weather { grid-column:span 5!important; } html[data-home-prototype='board'] #app .app-shell .home-layout-grid > .widget-search { grid-column:span 12!important; } html[data-home-prototype='board'] #app .app-shell .home-layout-grid > .widget-bookmarks { grid-column:span 7!important; } html[data-home-prototype='board'] #app .app-shell .home-layout-grid > .widget-workspace { grid-column:span 5!important; } }",
  "html[data-home-prototype='board'] #app .app-shell .shortcut-card, html[data-home-prototype='board'] #app .app-shell .workspace-focus-card, html[data-home-prototype='board'] #app .app-shell .todo-row { border:1px solid #71675D!important; border-radius:2px!important; box-shadow:2px 2px 0 rgba(43,39,35,.18)!important; background:#F5F0E6!important; color:#2B2723!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='board'] #app .app-shell .search-panel { border:1px solid #71675D!important; border-radius:2px!important; box-shadow:3px 3px 0 rgba(43,39,35,.22)!important; background:#F5F0E6!important; }",
  "html[data-home-prototype='board'] #app .app-shell .primary-button { background:#B5483A!important; border:1px solid #2B2723!important; border-radius:2px!important; color:#FFFFFF!important; box-shadow:2px 2px 0 rgba(43,39,35,.25)!important; }",

  ":root[data-home-prototype='folio'] { color-scheme: light; --bg:#FAF9F6; --text:#1C1B19; --muted:#6E6A63; --faint:#777168; --border:#D8D5CF; --surface:transparent; --surface-strong:#FFFFFF; --accent:#8C620C; --accent-soft:rgba(140,98,12,.10); --alaxee-glass-surface:transparent; --alaxee-glass-surface-raised:transparent; --alaxee-glass-highlight:transparent; --alaxee-glass-border:transparent; --alaxee-glass-shadow:none; --alaxee-glass-shadow-hover:none; --alaxee-glass-blur:none; --alaxee-glass-blur-secondary:none; --alaxee-glass-radius:0; --alaxee-glass-radius-inner:0; }",
  "html[data-home-prototype='folio'] body, html[data-home-prototype='folio'] #app .app-shell { background:#FAF9F6!important; color:#1C1B19!important; }",
  "html[data-home-prototype='folio'] .ambient-backdrop { display:none!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .topbar { background:#FAF9F6!important; border:0!important; border-bottom:1px solid #D8D5CF!important; border-radius:0!important; box-shadow:none!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .home-context, html[data-home-prototype='folio'] #app .app-shell .eyebrow { color:#8C620C!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .hero-card .clock-display, html[data-home-prototype='folio'] #app .app-shell .home-widget h2 { font-family:Georgia,'Songti SC','Noto Serif SC',serif!important; color:#1C1B19!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .home-layout-grid { column-gap:22px!important; row-gap:16px!important; }",
  "@media (min-width:761px) { html[data-home-prototype='folio'] #app .app-shell .home-layout-grid > .widget-hero { grid-column:span 4!important; } html[data-home-prototype='folio'] #app .app-shell .home-layout-grid > .widget-weather { grid-column:span 4!important; border-left:1px solid #D8D5CF!important; padding-left:16px!important; } html[data-home-prototype='folio'] #app .app-shell .home-layout-grid > .widget-search { grid-column:span 4!important; } html[data-home-prototype='folio'] #app .app-shell .home-layout-grid > .widget-bookmarks { grid-column:span 8!important; } html[data-home-prototype='folio'] #app .app-shell .home-layout-grid > .widget-workspace { grid-column:span 4!important; border-left:1px solid #D8D5CF!important; padding-left:16px!important; } }",
  "html[data-home-prototype='folio'] #app .app-shell :is(.hero-card,.weather-card,.shortcut-section,.workspace-teaser,.search-panel) { border:0!important; border-radius:0!important; box-shadow:none!important; background:transparent!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .widget-hero, html[data-home-prototype='folio'] #app .app-shell .widget-weather { border-bottom:1px solid #D8D5CF!important; padding-bottom:12px!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .search-panel { border-bottom:2px solid #8C620C!important; padding:10px 0!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .shortcut-grid { grid-template-columns:repeat(2,minmax(0,1fr))!important; gap:0 18px!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .shortcut-card { border:0!important; border-bottom:1px solid #D8D5CF!important; border-radius:0!important; box-shadow:none!important; background:transparent!important; color:#1C1B19!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .workspace-focus-card { border:0!important; border-bottom:1px solid #D8D5CF!important; border-radius:0!important; box-shadow:none!important; background:transparent!important; color:#1C1B19!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='folio'] #app .app-shell .primary-button { background:#8C620C!important; border:1px solid #8C620C!important; border-radius:0!important; box-shadow:none!important; color:#FFFFFF!important; }",

  ":root[data-home-prototype='station'] { color-scheme: dark; --bg:#121416; --text:#D8DCE0; --muted:#A0A7AE; --faint:#89929B; --border:#65717A; --surface:#1B1E22; --surface-strong:#24292E; --accent:#63B6C2; --accent-soft:rgba(99,182,194,.12); --alaxee-glass-surface:#1B1E22; --alaxee-glass-surface-raised:#24292E; --alaxee-glass-highlight:transparent; --alaxee-glass-border:#65717A; --alaxee-glass-shadow:none; --alaxee-glass-shadow-hover:none; --alaxee-glass-blur:none; --alaxee-glass-blur-secondary:none; --alaxee-glass-radius:3px; --alaxee-glass-radius-inner:2px; }",
  "html[data-home-prototype='station'] body, html[data-home-prototype='station'] #app .app-shell { background:#121416!important; color:#D8DCE0!important; }",
  "html[data-home-prototype='station'] .ambient-backdrop { display:none!important; }",
  "html[data-home-prototype='station'] #app .app-shell .topbar { background:#1B1E22!important; border:1px solid #65717A!important; border-radius:3px!important; box-shadow:none!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='station'] #app .app-shell .home-context, html[data-home-prototype='station'] #app .app-shell .eyebrow { color:#63B6C2!important; font-family:ui-monospace,Consolas,monospace!important; letter-spacing:.12em!important; }",
  "html[data-home-prototype='station'] #app .app-shell .home-layout-grid { column-gap:8px!important; row-gap:8px!important; }",
  "@media (min-width:761px) { html[data-home-prototype='station'] #app .app-shell .home-layout-grid > .widget-hero { grid-column:span 3!important; } html[data-home-prototype='station'] #app .app-shell .home-layout-grid > .widget-weather { grid-column:span 3!important; } html[data-home-prototype='station'] #app .app-shell .home-layout-grid > .widget-search { grid-column:span 6!important; } html[data-home-prototype='station'] #app .app-shell .home-layout-grid > .widget-bookmarks { grid-column:span 9!important; } html[data-home-prototype='station'] #app .app-shell .home-layout-grid > .widget-workspace { grid-column:span 3!important; } }",
  "html[data-home-prototype='station'] #app .app-shell :is(.glass-panel,.hero-card,.weather-card,.shortcut-section,.workspace-teaser,.search-panel,.shortcut-card,.workspace-focus-card,.todo-row) { border-radius:3px!important; box-shadow:none!important; backdrop-filter:none!important; }",
  "html[data-home-prototype='station'] #app .app-shell .shortcut-grid { grid-template-columns:repeat(3,minmax(0,1fr))!important; gap:6px!important; }",
  "html[data-home-prototype='station'] #app .app-shell .shortcut-card { background:#1B1E22!important; border:1px solid #65717A!important; color:#D8DCE0!important; min-height:52px!important; }",
  "html[data-home-prototype='station'] #app .app-shell .workspace-focus-card { background:#1B1E22!important; border:1px solid #65717A!important; color:#D8DCE0!important; }",
  "html[data-home-prototype='station'] #app .app-shell .search-panel { background:#1B1E22!important; border:1px solid #65717A!important; }",
  "html[data-home-prototype='station'] #app .app-shell .primary-button { background:#63B6C2!important; border:1px solid #63B6C2!important; border-radius:2px!important; box-shadow:none!important; color:#121416!important; }",
  "html[data-home-prototype='station'] #app .app-shell :is(.shortcut-card strong,.workspace-focus-item,.hero-card .date-line,.weather-card .weather-meta) { font-family:ui-monospace,Consolas,monospace!important; }",

  "@media (max-width:760px) {",
  "  :root[data-home-prototype] #app .app-shell .home-layout-grid { grid-template-columns:minmax(0,1fr)!important; gap:12px!important; }",
  "  :root[data-home-prototype] #app .app-shell .home-layout-grid > .home-widget { grid-column:1 / -1!important; }",
  "  :root[data-home-prototype] #app .app-shell .shortcut-grid { grid-template-columns:repeat(2,minmax(0,1fr))!important; }",
  "  :root[data-home-prototype='folio'] #app .app-shell .home-layout-grid > .widget-weather, :root[data-home-prototype='folio'] #app .app-shell .home-layout-grid > .widget-workspace { border-left:0!important; padding-left:0!important; }",
  "}",
].join('\n')

test('Home visual prototype directions capture comparable BOARD, FOLIO and STATION layouts', async ({ page }, testInfo) => {
  const prototypes = ['board', 'folio', 'station'] as const
  const captures: Array<Record<string, string | number>> = []
  await mockExperienceBaselineFixture(page)

  for (const prototype of prototypes) {
    for (const viewport of [
      { id: 'desktop-1440', width: 1440, height: 900 },
      { id: 'tablet-1024', width: 1024, height: 768 },
      { id: 'mobile-390', width: 390, height: 844 },
      { id: 'narrow-320', width: 320, height: 720 },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await expectHomeWidgetGalleryReady(page)
      await page.evaluate(() => document.fonts.ready)
      await page.addStyleTag({ content: homePrototypeCss })
      await page.evaluate((value) => {
        document.documentElement.dataset.homePrototype = value
        document.documentElement.dataset.motion = 'off'
      }, prototype)
      await page.waitForTimeout(80)

      const metrics = await page.evaluate(() => {
        const grid = document.querySelector<HTMLElement>('.home-layout-grid')
        if (!grid) throw new Error('Home prototype grid is missing.')
        const widgets = Array.from(grid.querySelectorAll<HTMLElement>('.home-widget')).map((widget) => {
          const rect = widget.getBoundingClientRect()
          return {
            id: Array.from(widget.classList).find((name) => name.startsWith('widget-')) || '',
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          }
        })
        return {
          viewportWidth: window.innerWidth,
          documentScrollWidth: document.documentElement.scrollWidth,
          background: getComputedStyle(document.body).backgroundColor,
          widgets,
        }
      })

      expect(metrics.documentScrollWidth, prototype + ' ' + viewport.id + ' should not overflow.')
        .toBeLessThanOrEqual(viewport.width + 1)
      expect(metrics.widgets).toHaveLength(5)

      const screenshotName = 'home-prototype-' + prototype + '-' + viewport.id + '.png'
      await page.screenshot({
        path: testInfo.outputPath(screenshotName),
        fullPage: true,
        animations: 'disabled',
      })
      captures.push({
        prototype,
        viewport: viewport.id,
        width: viewport.width,
        height: viewport.height,
        widgets: JSON.stringify(metrics.widgets),
      })
    }
  }

  await testInfo.attach('home-prototype-capture-manifest', {
    body: Buffer.from(JSON.stringify({
      prototypes,
      fixedFixture: '12 bookmarks / 5 todo / 5 notes / fixed Seoul weather',
      layoutPersistence: 'data-home-prototype is transient DOM state; no user layout or visual preference is written',
      captures,
    }, null, 2)),
    contentType: 'application/json',
  })
})
