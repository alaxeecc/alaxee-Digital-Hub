import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [appShell, homePage, searchWidget] = await Promise.all([
  readFile(new URL('../src/App.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/core/search/SearchWidget.vue', import.meta.url), 'utf8'),
])

test('Home startup waits for account profile and wallpaper before announcing readiness', () => {
  assert.match(appShell, /latestAppearanceLoad = loadAppearance\(userId\)/)
  assert.match(appShell, /accountProfileLoad = refreshAccountProfile\(\)/)
  assert.match(appShell, /Promise\.allSettled\(\[latestAppearanceLoad, accountProfileLoad\]\)/)
  assert.match(appShell, /dataset\.appStartupReady = 'true'/)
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
  assert.match(appShell, /Promise\.allSettled\(\[latestAppearanceLoad, accountProfileLoad\]\)/)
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
