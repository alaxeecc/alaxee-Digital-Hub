import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const mainCss = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const interactionCss = await readFile(new URL('../src/styles/interaction-craft.css', import.meta.url), 'utf8')
const materialsCss = await readFile(new URL('../src/styles/visual-materials.css', import.meta.url), 'utf8')

function rules(source, selector) {
  const uncommented = source.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...uncommented.matchAll(/([^{}]+)\{([^{}]*)\}/gs)]
    .filter((match) => match[1].split(',').some((part) => part.trim() === selector))
    .map((match) => match[2])
}

function rule(source, selector, predicate = () => true) {
  const match = rules(source, selector).find(predicate)
  assert.ok(match, 'Required visual effect rule is missing or changed: ' + selector)
  return match
}

function requireAnimation(source, selector, animationName, duration) {
  const body = rule(source, selector, (candidate) => candidate.replace(/\s/g, '').includes('animation:' + animationName + duration + 's')).replace(/\s/g, '')
  assert.ok(body.includes('animation:' + animationName + duration + 's'), 'Animation name or duration changed: ' + animationName)
  assert.ok(source.includes('@keyframes ' + animationName), 'Missing keyframes: ' + animationName)
}

test('CSS selector extraction ignores leading block comments', () => {
  const fixture = '/* visual preset comment */\n.sample-aurora { animation: aurora-ribbon 42s; }'
  const body = rule(fixture, '.sample-aurora')
  assert.ok(body.includes('animation: aurora-ribbon 42s'))
})

test('Aurora ambient foundation retains full blur, saturation and continuous drift', () => {
  const before = rule(mainCss, '.ambient-backdrop::before', (body) => body.includes('filter: blur(48px) saturate(1.16)'))
  assert.ok(before.includes('animation: alaxee-ambient-drift 34s'))
  assert.ok(before.includes('opacity: .92'))
  const pseudo = rule(mainCss, '.ambient-backdrop::before', (body) => body.includes('will-change: transform, opacity'))
  assert.ok(pseudo.includes('will-change: transform, opacity'))
  assert.ok(mainCss.includes('@keyframes alaxee-ambient-drift'))
})

test('particle and texture layer retains its full multi-layer composition and motion', () => {
  const after = rule(mainCss, '.ambient-backdrop::after', (body) => body.includes('animation: alaxee-particle-float 46s'))
  assert.ok(after.includes('opacity: .6'))
  assert.ok((after.match(/radial-gradient/g) ?? []).length >= 4)
  assert.ok(mainCss.includes('@keyframes alaxee-particle-float'))
})

test('Aurora ribbon remains independently animated with its full 42-second cycle', () => {
  const aurora = rule(mainCss, ":root[data-visual-preset='aurora'] .ambient-backdrop::after")
  assert.ok(aurora.includes('repeating-linear-gradient'))
  assert.ok(aurora.includes('animation: alaxee-aurora-ribbon 42s'))
  assert.ok(mainCss.includes('@keyframes alaxee-aurora-ribbon'))
})

test('glass material keeps primary and secondary blur tokens and panel backdrop blur', () => {
  const glass = rule(mainCss, '.glass-panel', (body) => body.includes('backdrop-filter: blur(22px)'))
  assert.ok(materialsCss.includes('--alaxee-glass-blur: blur(22px) saturate(1.12)'))
  assert.ok(materialsCss.includes('--alaxee-glass-blur-secondary: blur(14px) saturate(1.06)'))
  assert.ok(glass.includes('backdrop-filter: blur(22px)'))
})

test('Solstice, Prism and Nocturne retain their named themed animation cycles', () => {
  requireAnimation(mainCss, ":root[data-visual-preset='solstice'] .ambient-backdrop::after", 'alaxee-solstice-rays', '58')
  requireAnimation(mainCss, ":root[data-visual-preset='prism'] .ambient-backdrop::after", 'alaxee-prism-refraction', '38')
  requireAnimation(mainCss, ":root[data-visual-preset='nocturne'] .ambient-backdrop::after", 'alaxee-nocturne-ripple', '54')
})

test('Living Observatory and weather orbital effects remain present', () => {
  const scan = rule(mainCss, '.observatory-scan', (body) => body.includes('animation: observatory-scan-pass 36s'))
  assert.ok(mainCss.includes('@keyframes observatory-beacon-pulse'))
  assert.ok(interactionCss.includes('animation: weather-orbit-turn 72s linear infinite'))
  assert.ok(interactionCss.includes('@keyframes weather-orbit-turn'))
  assert.ok(scan.includes('animation: observatory-scan-pass 36s'))
})

test('Nebula, Abyss, Ember and Moonlit theme motion names and full durations remain present', () => {
  requireAnimation(mainCss, ":root[data-visual-preset='nebula']:not([data-wallpaper='true']) .ambient-backdrop::after", 'nebula-drift', '72')
  requireAnimation(mainCss, ":root[data-visual-preset='abyss']:not([data-wallpaper='true']) .ambient-backdrop::after", 'abyss-current', '66')
  requireAnimation(mainCss, ":root[data-visual-preset='ember']:not([data-wallpaper='true']) .ambient-backdrop::after", 'ember-drift', '48')
  requireAnimation(mainCss, ":root[data-visual-preset='moonlit']:not([data-wallpaper='true']) .ambient-backdrop::after", 'moon-mist', '72')
})

test('motion-off and reduced-motion accessibility branches remain explicit', () => {
  assert.ok(mainCss.includes(":root[data-motion='off']"))
  assert.ok(mainCss.includes('@media (prefers-reduced-motion: reduce)'))
})
