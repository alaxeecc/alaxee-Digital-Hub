import { test, expect, type Page } from '@playwright/test'

const recipes = [
  { id: 'paper-board', radius: '8px', text: 'rgb(43, 39, 35)', background: 'rgb(200, 185, 166)' },
  { id: 'print-flat', radius: '0px', text: 'rgb(28, 27, 25)', background: 'rgb(250, 249, 246)' },
  { id: 'instrument', radius: '4px', text: 'rgb(216, 220, 224)', background: 'rgb(18, 20, 22)' },
] as const

const viewports = [
  { id: 'desktop-1440', width: 1440, height: 900 },
  { id: 'mobile-390', width: 390, height: 844 },
  { id: 'narrow-320', width: 320, height: 720 },
] as const

async function stabilizeWeather(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-01T12:00:00+09:00'))
  await page.route('**/geocoding-api.open-meteo.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      results: [{ name: 'Seoul', latitude: 37.5665, longitude: 126.978, country: 'South Korea', admin1: 'Seoul' }],
    }),
  }))
  await page.route('**/api.open-meteo.com/v1/forecast**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      current: { time: '2026-11-01T12:00', temperature_2m: 17, relative_humidity_2m: 48, apparent_temperature: 16, weather_code: 2, wind_speed_10m: 2.4 },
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

for (const recipe of recipes) {
  for (const viewport of viewports) {
    test('Home Preview material: ' + recipe.id + ' at ' + viewport.id, async ({ page }, testInfo) => {
      const pageErrors: string[] = []
      page.on('pageerror', (error) => pageErrors.push(error.message))
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      await stabilizeWeather(page)
      await page.goto('/?alaxee-material=' + recipe.id, { waitUntil: 'domcontentloaded' })

      await expect(page.locator('.home-view')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-material-recipe', recipe.id)
      const hero = page.locator('.hero-card')
      await expect(hero).toBeVisible()

      const metrics = await page.evaluate(() => {
        const root = document.documentElement
        const home = document.querySelector('.home-view')
        const heroCard = document.querySelector('.hero-card')
        if (!(home instanceof HTMLElement) || !(heroCard instanceof HTMLElement)) {
          throw new Error('Home material fixture is missing its primary surface.')
        }
        const heroStyle = getComputedStyle(heroCard)
        return {
          recipe: root.getAttribute('data-material-recipe'),
          text: getComputedStyle(home).getPropertyValue('--text').trim(),
          bodyBackground: getComputedStyle(document.body).backgroundColor,
          borderRadius: heroStyle.borderRadius,
          backdropFilter: heroStyle.backdropFilter,
          documentWidth: root.scrollWidth,
          viewportWidth: root.clientWidth,
        }
      })

      expect(metrics.recipe).toBe(recipe.id)
      expect(metrics.text).toBe(recipe.text)
      expect(metrics.bodyBackground).toBe(recipe.background)
      expect(metrics.borderRadius).toBe(recipe.radius)
      expect(metrics.backdropFilter).toBe('none')
      expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth + 1)
      expect(pageErrors, 'No uncaught browser runtime errors.').toEqual([])

      await page.evaluate(() => document.fonts.ready)
      await page.addStyleTag({
        content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }',
      })
      await page.waitForTimeout(100)
      const screenshotPath = testInfo.outputPath('home-' + recipe.id + '-' + viewport.id + '.png')
      await page.screenshot({ path: screenshotPath, fullPage: false, animations: 'disabled' })
      await testInfo.attach('material-recipe-metrics', {
        body: Buffer.from(JSON.stringify({ recipe: recipe.id, viewport, metrics }, null, 2)),
        contentType: 'application/json',
      })
      await testInfo.attach('material-recipe-screenshot', {
        path: screenshotPath,
        contentType: 'image/png',
      })
    })
  }
}

test('normal Home Preview without an experiment keeps the original material system', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.home-view')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-material-recipe')
})
