import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const homePage = await readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8')
const homeStyles = await readFile(new URL('../src/styles/home-redesign.css', import.meta.url), 'utf8')
const layoutStyles = await readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')
const observerStart = homePage.indexOf('function observeHomeFit() {')
const observerEnd = homePage.indexOf('\n\nuseDialogFocus', observerStart)
const observerSource = homePage.slice(observerStart, observerEnd)
const callbackStart = observerSource.indexOf('homeFitMutationObserver = new MutationObserver((records) => {')
const callbackEnd = observerSource.indexOf('\n  })', callbackStart)
const mutationCallback = observerSource.slice(callbackStart, callbackEnd)

test('Home fit observes newly inserted targets and releases removed targets incrementally', () => {
  assert.ok(observerSource.includes('const homeFitTargetSelector ='))
  assert.ok(observerSource.includes('const observeHomeFitTree = (node: Node) =>'))
  assert.ok(observerSource.includes('const unobserveHomeFitTree = (node: Node) =>'))
  assert.ok(observerSource.includes('record.addedNodes.forEach(observeHomeFitTree)'))
  assert.ok(observerSource.includes('record.removedNodes.forEach(unobserveHomeFitTree)'))
  assert.ok(observerSource.includes('homeFitObserver?.unobserve(target)'))
  assert.ok(observerSource.includes('observedTargets.delete(target)'))
})

test('Home fit does not rescan the entire DOM inside each mutation callback', () => {
  assert.ok(mutationCallback.length > 0, 'MutationObserver callback should be present')
  assert.doesNotMatch(mutationCallback, /querySelectorAll/)
  assert.ok(observerSource.includes('observeHomeFitTree(homeElement)'))
})

test('ResizeObserver remains the geometry signal and text changes still schedule fit checks', () => {
  assert.ok(observerSource.includes('new ResizeObserver(scheduleHomeFitCheck)'))
  assert.ok(observerSource.includes('homeFitObserver.observe(homeElement)'))
  assert.ok(observerSource.includes('characterData: true'))
  assert.ok(mutationCallback.includes('scheduleHomeFitCheck()'))
})


test('desktop Home is constrained to the real viewport space so fit detection can see overflow', () => {
  assert.match(layoutStyles, /\.app-shell\.app-shell-home\s*\{[^}]*height:\s*100vh;[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden;/)
  assert.match(layoutStyles, /\.app-shell\.app-shell-home > \.main-content\s*\{[^}]*min-height:\s*0;[^}]*overflow:\s*hidden;/)
  assert.match(homeStyles, /\.home-view\.home-view-spatial\s*\{[^}]*height:\s*100%;[^}]*min-height:\s*0;[^}]*overflow:\s*hidden;/)
  assert.match(homePage, /homeElement\.scrollHeight <= homeElement\.clientHeight \+ 1/)
})

test('desktop Home fit levels reclaim outer vertical space and short screens keep the viewport shell fixed', () => {
  assert.match(homeStyles, /home-view\.home-fit-compact\s*\{[^}]*padding-top:[^}]*gap:/)
  assert.match(homeStyles, /home-view\.home-fit-dense\s*\{[^}]*padding-top:[^}]*gap:/)
  assert.match(layoutStyles, /\.app-shell\.app-shell-home\s*\{[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden;/)
  assert.match(homeStyles, /home-view\.home-fit-scroll\s*\{[^}]*overflow-y:\s*auto;/)
  assert.doesNotMatch(homeStyles, /@media \(min-width: 901px\) and \(max-height: 680px\)[\s\S]*?height:\s*auto;/)
})


test('Home retains all content when dense fit still exceeds the viewport', () => {
  assert.match(homePage, /const homeFitScrollFallback = ref\(false\)/)
  assert.match(homePage, /if \(homeFitLevel\.value >= 2\)\s*\{\s*homeFitScrollFallback\.value = true/)
  assert.match(homePage, /'home-fit-scroll': homeFitScrollFallback/)
  assert.match(homeStyles, /home-view\.home-view-spatial\.home-fit-scroll\s*\{[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior-y:\s*contain;/)
})
