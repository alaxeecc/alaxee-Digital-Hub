import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const [html, svg, app] = await Promise.all([
  readFile(path.join(root, 'index.html'), 'utf8'),
  readFile(path.join(root, 'screen-artwork.svg'), 'utf8'),
  readFile(path.join(root, 'app.js'), 'utf8'),
])

test('runtime embeds the sole approved SVG artwork instead of recreating the design', () => {
  assert.match(html, /<main class="screen" id="screen"/)
  assert.match(app, /fetch\('\.\/screen-artwork\.svg'/)
  assert.match(app, /querySelector\('#screen'\)\.innerHTML = await artwork\.text\(\)/)
  assert.doesNotMatch(html, /<svg[\s>]/)
})

test('the approved artboard retains the fixed 720 by 1280 coordinates', () => {
  assert.match(svg, /width="720" height="1280" viewBox="0 0 720 1280"/)
  assert.match(svg, /id="clock" x="48" y="231"/)
  assert.match(svg, /id="calendar-date-line" x="57" y="274"/)
  assert.match(svg, /id="cloudflareSpeed" x="52" y="545"/)
  assert.match(svg, /id="cpuTemp" x="204" y="1052"/)
  assert.match(svg, /id="gpuTemp" x="516" y="1052"/)
  assert.match(svg, /id="updatedAt" x="664" y="1248"/)
})

test('SVG data targets are unique and all dynamic fields have a target', () => {
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])
  assert.equal(ids.length, new Set(ids).size)
  for (const id of [
    'clock', 'calendar-date-line', 'calendar-event-slot', 'calendar-event-text',
    'weatherTemp', 'weatherText', 'monitorDot', 'monitorStatus',
    'cloudflareWinner', 'vpsWinner', 'cloudflareSpeed', 'vpsSpeed',
    'cloudflareLatencyValue', 'vpsLatencyValue', 'cpuTemp', 'cpuLoad',
    'gpuTemp', 'gpuLoad', 'ramUsed', 'ramTotal', 'ramPercent', 'ramTrackFill',
    'vramUsed', 'vramTotal', 'vramPercent', 'vramTrackFill',
    'localTraffic', 'uploadRate', 'uploadUnit', 'downloadRate', 'downloadUnit', 'updatedAt',
  ]) assert.ok(ids.includes(id), 'Missing SVG data target: ' + id)
})

test('local traffic belongs to the network section and remains above hardware', () => {
  const trafficAt = svg.indexOf('id="localTraffic"')
  const hardwareAt = svg.indexOf('>硬件</text>')
  assert.ok(trafficAt > svg.indexOf('id="vpsLatencyValue"'))
  assert.ok(hardwareAt > trafficAt)
  assert.match(svg, /id="updatedAt" x="664" y="1248"/)
})

test('upload and download require separate directional byte counters', () => {
  assert.match(app, /traffic\.uploadBytesPerSecond/)
  assert.match(app, /traffic\.downloadBytesPerSecond/)
  assert.doesNotMatch(app, /traffic\.bytesPerSecond[^A-Za-z]/)
})
