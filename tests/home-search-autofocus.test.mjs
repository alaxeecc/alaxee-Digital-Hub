import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [appShell, homePage, searchWidget] = await Promise.all([
  readFile(new URL('../src/App.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/core/search/SearchWidget.vue', import.meta.url), 'utf8'),
])

test('Home startup waits only for appearance, never for the account-profile round trip', () => {
  // 决策（2026-12-08，REBUILD-PLAN §5.1）：启动屏障只等外观（主题/壁纸），
  // 不等 account-profile 请求——后者会把首屏拖到一次额外的网络往返之后。
  // 焦点是否就绪不应取决于头像是否加载完成。
  assert.match(appShell, /latestAppearanceLoad = loadAppearance\(userId\)/)
  assert.match(appShell, /await latestAppearanceLoad/)
  assert.match(appShell, /dataset\.appStartupReady = 'true'/)
  assert.doesNotMatch(appShell, /accountProfileLoad/)
  assert.doesNotMatch(appShell, /Promise\.allSettled\(\[latestAppearanceLoad, accountProfileLoad\]\)/)
})

test('Home startup re-arms its readiness barrier for each authenticated identity', () => {
  assert.match(homePage, /\[ready\.value, user\.value\?\.id\]/)
  assert.match(homePage, /homeStartupReady = false[\s\S]*dataset\.homeStartupReady = 'false'/)
  assert.match(homePage, /await initializeHome\(\)[\s\S]*await nextTick\(\)[\s\S]*dataset\.homeStartupReady = 'true'[\s\S]*alaxee:home-startup-ready/)
  assert.doesNotMatch(homePage, /if \(!homeStartupReady\)/)
  assert.doesNotMatch(homePage, /onMounted\(async \(\) => \{[\s\S]*?await initializeHome\(\)/)
})

test('App startup barrier resets on Home re-entry and authenticated identity changes', () => {
  assert.match(appShell, /delete root\.dataset\.homeSearchStartupFocusUsed/)
  assert.match(appShell, /appStartupIdentityInitialized = false/)
  assert.match(appShell, /appStartupUserId === userId/)
  assert.match(appShell, /appStartupUserId = userId/)
  assert.match(appShell, /root\.dataset\.appStartupReady = 'false'/)
  assert.doesNotMatch(appShell, /accountProfileLoad/)
})

test('Search waits for both startup barriers and never refocuses after user interaction', () => {
  assert.match(searchWidget, /dataset\.appStartupReady !== 'true'/)
  assert.match(searchWidget, /dataset\.homeStartupReady !== 'true'/)
  assert.match(searchWidget, /dataset\.appStartupInteracted === 'true'/)
  assert.match(searchWidget, /activeElement !== document\.body/)
  assert.match(searchWidget, /homeSearchStartupFocusUsed = 'true'/)
  assert.match(searchWidget, /function onAppStartupReady\(\)[\s\S]*startupFocusResolved = false/)
  assert.match(searchWidget, /onAppStartupReady\)/)
  assert.match(searchWidget, /function onWindowFocus\(\)[\s\S]*tryFocusAfterStartup\(\)/)
  assert.doesNotMatch(searchWidget, /addEventListener\('focus', onAppStartupReady\)/)
  assert.match(searchWidget, /input\.focus\(\{ preventScroll: true \}\)/)
  assert.doesNotMatch(searchWidget, /\bautofocus\b/)
})

test('Login-route interactions do not suppress Home autofocus after sign-in', () => {
  assert.match(appShell, /if \(route\.path !== '\/'\) return/)
  assert.match(appShell, /watch\(\(\) => route\.path, \(path\) => \{[\s\S]*?delete root\.dataset\.appStartupInteracted[\s\S]*?delete root\.dataset\.homeSearchStartupFocusUsed[\s\S]*?\}, \{ immediate: true, flush: 'sync' \}\)/)
})
