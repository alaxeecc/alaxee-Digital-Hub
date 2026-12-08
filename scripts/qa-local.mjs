#!/usr/bin/env node
/**
 * 本地可验证性检查（不依赖浏览器下载）。
 *
 * 背景：本仓库的 Playwright suite 依赖 Chromium，但在受限环境里装不上，
 * 且 GitHub Actions 因账单停摆。于是「没有任何人能看见页面好不好」——
 * 这是之前所有视觉改动都变成盲改的根本原因。
 *
 * 这个脚本做三件不需要浏览器的事：
 *   1. 起 dev server，逐个请求页面模块，确认都能编译
 *   2. 检查关键 CSS 契约是否真的存在
 *   3. 报告首屏资源体积（JS/CSS gzip）
 *
 * 用法：npm run qa:local
 */
import { spawn } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import path from 'node:path'

const PORT = 5199
const BASE = `http://127.0.0.1:${PORT}`

const PAGES = [
  '/', '/src/main.ts', '/src/pages/HomePage.vue', '/src/pages/WorkspacePage.vue',
  '/src/pages/SettingsPage.vue', '/src/pages/AuthPage.vue', '/src/pages/PublicPage.vue',
]

const CSS_CONTRACTS = [
  ['Home 一屏优先但可滚动', 'layout-system.css', /#app \.app-shell\.app-shell-home\s*\{[^}]*height:\s*auto[^}]*min-height:\s*100dvh/s],
  ['Home 不再裁切溢出', 'layout-system.css', /\.app-shell-home > \.main-content\s*\{[^}]*overflow:\s*visible/s],
  ['书签卡片指针光晕', 'interaction-craft.css', /\.bookmark-launcher-pointer-aura\s*\{/],
  ['减少动态效果兜底', 'main.css', /prefers-reduced-motion:\s*reduce/],
  ['书签卡片几何', 'home-redesign.css', /\.bookmark-launcher-card\s*\{[^}]*min-height:\s*72px/s],
]

let failed = 0
const ok = (m) => console.log(`  \x1b[32m✓\x1b[0m ${m}`)
const bad = (m) => { failed++; console.log(`  \x1b[31m✗\x1b[0m ${m}`) }

async function waitForServer(timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const r = await fetch(BASE + '/', { signal: AbortSignal.timeout(1500) })
      if (r.ok) return true
    } catch { /* 还没起来 */ }
    await new Promise((r) => setTimeout(r, 300))
  }
  return false
}

async function main() {
  console.log('\n\x1b[1mALAXEE 本地验证\x1b[0m\n')

  console.log('1) 启动 dev server 并编译每个页面模块')
  // 显式绑定 127.0.0.1：Vite 默认只监听 IPv6 的 localhost，会让 IPv4 请求落空。
  const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: 'ignore', detached: true,
  })
  try {
    if (!await waitForServer()) throw new Error('dev server 启动超时')
    for (const p of PAGES) {
      const r = await fetch(BASE + p, { signal: AbortSignal.timeout(20_000) })
      const body = await r.text()
      const hasError = r.status >= 400
        || body.includes('__vite_error_overlay')
        || body.includes('Transform failed')
      if (hasError) bad(`${p} (${r.status})`)
      else ok(p)
    }
  } finally {
    try { process.kill(-server.pid, 'SIGTERM') } catch { server.kill() }
  }

  console.log('\n2) 样式契约')
  for (const [label, file, re] of CSS_CONTRACTS) {
    const css = await readFile(path.join('src/styles', file), 'utf8')
    if (re.test(css)) ok(`${label}  (${file})`)
    else bad(`${label}  (${file}) —— 契约缺失`)
  }

  console.log('\n3) 构建产物体积')
  try {
    const dir = 'dist/assets'
    const files = await readdir(dir)
    let jsTotal = 0
    let cssTotal = 0
    for (const f of files) {
      const buf = await readFile(path.join(dir, f))
      const gz = gzipSync(buf).length
      if (f.endsWith('.js')) jsTotal += gz
      if (f.endsWith('.css')) cssTotal += gz
    }
    console.log(`  JS  gzip ${(jsTotal / 1024).toFixed(1)} KB`)
    console.log(`  CSS gzip ${(cssTotal / 1024).toFixed(1)} KB`)
    console.log(`  合计     ${((jsTotal + cssTotal) / 1024).toFixed(1)} KB`)
    if (jsTotal + cssTotal > 400 * 1024) bad('首屏资源超过 400 KB 预算')
    else ok('首屏资源在 400 KB 预算内')
  } catch {
    console.log('  （尚未构建，跳过。先运行 npm run build）')
  }

  console.log(failed === 0 ? '\n\x1b[32m全部通过\x1b[0m\n' : `\n\x1b[31m${failed} 项失败\x1b[0m\n`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(1) })
