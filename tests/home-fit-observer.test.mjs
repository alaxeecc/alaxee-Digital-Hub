import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const homePage = await readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8')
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
