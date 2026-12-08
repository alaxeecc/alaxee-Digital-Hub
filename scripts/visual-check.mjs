#!/usr/bin/env node
/**
 * 视觉检查：真实截图，供人工与 AI 审阅「好不好看」。
 *
 * 背景：CI 与本地常规环境都没有浏览器，`e2e/visual-qa.spec.ts` 因此长期
 * 只能「写得对」却「跑不了」。这个脚本用另一条路拿到 Chromium：
 * `@sparticuz/chromium` 把无头浏览器二进制打包在 npm 里（原本面向
 * AWS Lambda），配套的 al2023 压缩包内含 NSS/NSPR 动态库，
 * 解压后 LD_LIBRARY_PATH 一挂即可运行，无需 root、无需 apt。
 *
 * 设计要点：
 *  - 浏览器与依赖**不写入本仓库的 package.json**，只装到 BROWSER_DIR
 *    （默认 /tmp/alaxee-visual）；沙箱重建后重跑 setup 即可。
 *  - 未安装时打印可复制粘贴的一条命令，绝不静默失败。
 *  - 截图默认落在 /tmp，避免把几十 MB 的 png 提交进 Git。
 *  - 不依赖站点登录：未登录时首页会走访客态；需要登录态的截图请传 --auth。
 *
 * 用法：
 *   node scripts/visual-check.mjs setup        # 一次性准备浏览器
 *   node scripts/visual-check.mjs              # 截三视口 × 四时段 + 四预设
 *   node scripts/visual-check.mjs --only=home --theme=xi
 */

import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const BROWSER_DIR = process.env.BROWSER_DIR || '/tmp/alaxee-visual'
const CHROMIUM_DIR = process.env.CHROMIUM_DIR || '/tmp/alaxee-chromium'
const OUT_DIR = process.env.SHOT_DIR || '/tmp/alaxee-shots'
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5173'

const VIEWPORTS = [
  { id: 'mobile', width: 390, height: 844, dsf: 2 },
  { id: 'laptop', width: 1440, height: 900, dsf: 1 },
  { id: 'wide', width: 2560, height: 1440, dsf: 1 },
]

// alaxee-kit 的四套视觉预设（data-ax-theme）
const PRESETS = ['xi', 'dusk', 'glass', 'alaxee']

const args = process.argv.slice(2)
const has = (name) => args.some((a) => a === `--${name}` || a.startsWith(`--${name}=`))
const opt = (name, fallback = null) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}

function setup() {
  fs.mkdirSync(BROWSER_DIR, { recursive: true })
  const pkg = path.join(BROWSER_DIR, 'package.json')
  if (!fs.existsSync(pkg)) {
    fs.writeFileSync(pkg, JSON.stringify({ name: 'alaxee-visual-browser', private: true, type: 'module' }, null, 2))
  }
  console.log(`→ 安装浏览器运行依赖到 ${BROWSER_DIR}`)
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--no-save', '@sparticuz/chromium', 'puppeteer-core'], {
    cwd: BROWSER_DIR,
    stdio: 'inherit',
  })
  fs.rmSync(CHROMIUM_DIR, { recursive: true, force: true })
  console.log('→ 解压 Chromium 与系统库')
  execFileSync(process.execPath, [path.join(import.meta.dirname, 'visual-check.mjs'), '__extract'], {
    cwd: BROWSER_DIR,
    stdio: 'inherit',
  })
  console.log('✅ 准备完成，可以运行：node scripts/visual-check.mjs')
}

/** 解压 chromium 二进制 + NSS/NSPR 动态库（需在 BROWSER_DIR 下执行以便解析模块） */
async function extract() {
  const require = createRequire(path.join(BROWSER_DIR, 'noop.cjs'))
  const zlib = require('node:zlib')
  const chromiumEntry = require.resolve('@sparticuz/chromium')
  const pkgRoot = path.resolve(chromiumEntry, '../..')
  const out = CHROMIUM_DIR
  fs.mkdirSync(out, { recursive: true })
  fs.mkdirSync(path.join(out, 'lib'), { recursive: true })

  const unbrotli = (src, dest) => {
    fs.writeFileSync(dest, zlib.brotliDecompressSync(fs.readFileSync(src)))
    return dest
  }
  unbrotli(path.join(pkgRoot, 'bin/chromium.br'), path.join(out, 'chromium'))
  fs.chmodSync(path.join(out, 'chromium'), 0o755)

  const tarPath = unbrotli(path.join(pkgRoot, 'bin/al2023.tar.br'), path.join(out, 'al2023.tar'))
  execFileSync('tar', ['-xf', tarPath, '-C', out])
  fs.rmSync(tarPath, { force: true })
  console.log(`   chromium → ${out}/chromium`)
  console.log(`   libs     → ${out}/lib`)
}

if (args.includes('__extract')) {
  await extract()
  process.exit(0)
}
if (args.includes('setup')) {
  setup()
  process.exit(0)
}

// ---------- 截图 ----------
const require = createRequire(path.join(BROWSER_DIR, 'noop.cjs'))
let puppeteer
try {
  puppeteer = require('puppeteer-core')
} catch {
  console.error('✗ 浏览器依赖尚未安装。请先运行：\n\n  node scripts/visual-check.mjs setup\n')
  process.exit(1)
}

const EXEC = path.join(CHROMIUM_DIR, 'chromium')
const LIB = path.join(CHROMIUM_DIR, 'lib')
if (!fs.existsSync(EXEC)) {
  console.error('✗ 找不到 Chromium 二进制。请先运行：\n\n  node scripts/visual-check.mjs setup\n')
  process.exit(1)
}
process.env.LD_LIBRARY_PATH = [LIB, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')

const only = opt('only') // 路由筛选
const onlyTheme = opt('theme')
const fullPage = has('full')

fs.mkdirSync(OUT_DIR, { recursive: true })

const browser = await puppeteer.launch({
  executablePath: EXEC,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--font-render-hinting=none',
    '--force-color-profile=srgb',
  ],
})

const viewports = VIEWPORTS.filter((v) => !opt('viewport') || opt('viewport').split(',').includes(v.id))
const presets = PRESETS.filter((p) => !onlyTheme || onlyTheme.split(',').includes(p))
const results = []

for (const vp of viewports) {
  for (const preset of presets) {
    const page = await browser.newPage()
    await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: vp.dsf })
    page.on('pageerror', (err) => console.warn(`   ⚠ 页面报错: ${err.message}`))

    // 先落地再设预设，避免被 index.html 的 auto 覆盖
    await page.goto(BASE_URL, { waitUntil: 'networkidle2', timeout: 60_000 })
    await page.evaluate((theme) => {
      document.documentElement.dataset.axTheme = theme
    }, preset)
    await page.evaluate(() => document.fonts.ready)
    await new Promise((r) => setTimeout(r, 700))

    const name = `${only || 'home'}__${vp.id}__${preset}${fullPage ? '__full' : ''}.png`
    const file = path.join(OUT_DIR, name)
    await page.screenshot({ path: file, fullPage })
    const size = fs.statSync(file).size
    results.push({ name, size })
    console.log(`✓ ${name}  ${(size / 1024).toFixed(0)} KB`)
    await page.close()
  }
}

await browser.close()
console.log(`\n共 ${results.length} 张，输出目录：${OUT_DIR}`)
