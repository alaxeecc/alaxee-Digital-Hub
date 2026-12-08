#!/usr/bin/env node
/**
 * 从上游 alaxee-Proxy 仓库同步 alaxee-kit 设计套件到 public/kit/。
 *
 * 为什么 vendor 而不是 submodule / CDN：
 *   - 仓库必须能独立构建（`npm ci && npm run build` 不能依赖网络或另一个仓库）
 *   - 预览/生产部署只需一份静态文件
 *   - 升级是一条命令，且记录上游 commit SHA，可复现
 *
 * 用法：
 *   npm run sync:kit              # 同步当前 main
 *   npm run sync:kit -- --dry-run # 只看会做什么
 *
 * 每次同步都会写入 public/kit/VERSION，记录上游 SHA 与时间。
 * 不要手工修改 public/kit/ 下的文件——改上游仓库再同步。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

// ESM 里没有 require；归档环境（沙箱/CI）里 gh CLI 是最可靠的 GitHub 通道。
const require = createRequire(import.meta.url)

const OWNER = 'alaxeecc'
const REPO = 'alaxee-Proxy'
const KIT_PATH = 'alaxee-kit'
const OUT_DIR = path.join('public', 'kit')

const DRY = process.argv.includes('--dry-run')

/**
 * 需要同步的清单。
 * 字体**不在**此列：上游是完整思源宋体（3 MB 中文字形），
 * 直接引入会让起始页首屏多 3 MB。字体走 scripts/build-font-subset.mjs 单独生成。
 */
const WANTED = [
  'tokens/tokens.css',
  'tokens/tokens.json',
  'tokens/tailwind.preset.js',
  'ui/alaxee-ui.css',
  'ui/alaxee-ui.js',
  'brand/logo/logo-h-light.svg',
  'brand/logo/logo-h-dark.svg',
  'brand/web/favicon.svg',
  'brand/web/favicon.ico',
  'brand/web/apple-touch-icon.png',
  'brand/web/icon-192.png',
  'brand/web/icon-512.png',
  'brand/web/icon-maskable-512.png',
  'brand/web/site.webmanifest',
  'brand/web/head.html',
  'README.md',
]

/** 四时段图标：只取网页实际会用到的尺寸（animated 供动效，static 供减动效） */
const ICON_PERIODS = ['night', 'day', 'morning', 'noon']
for (const p of ICON_PERIODS) {
  WANTED.push(`brand/icons/animated/icon-${p}.svg`)
  WANTED.push(`brand/icons/animated/icon-${p}-small.svg`)
  WANTED.push(`brand/icons/static/icon-${p}.svg`)
  WANTED.push(`brand/icons/static/icon-${p}-small.svg`)
}
WANTED.push('brand/icons/animated/icon-day-rise.svg')

/**
 * 读取 GitHub API。
 *
 * 优先使用 `gh api`：它复用已登录的凭据，且在企业代理 / 自签证书环境
 * （如本项目的沙箱）里能正常工作。没有 gh 时回退到内置 fetch。
 * 两条路径都需要网络；脚本不包含任何绕过证书校验的代码。
 */
const HAS_GH = (() => {
  try {
    const { execSync } = require('node:child_process')  // 见下：顶层已 createRequire
    execSync('gh --version', { stdio: 'ignore' })
    return true
  } catch { return false }
})()

async function ghApi(endpoint) {
  if (HAS_GH) {
    const { execFileSync } = await import('node:child_process')
    const raw = execFileSync('gh', ['api', endpoint, '-H', 'Accept: application/vnd.github+json'], {
      maxBuffer: 32 * 1024 * 1024,
    })
    return JSON.parse(raw.toString('utf8'))
  }
  const res = await fetch(`https://api.github.com/${endpoint}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
    },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function ghFetchFile(filePath) {
  try {
    const json = await ghApi(`repos/${OWNER}/${REPO}/contents/${KIT_PATH}/${filePath}`)
    return Buffer.from(json.content, 'base64')
  } catch (e) {
    throw new Error(`${filePath}: ${e.message}`)
  }
}

async function upstreamSha() {
  const json = await ghApi(`repos/${OWNER}/${REPO}/commits/main`)
  if (!json?.sha) throw new Error('无法读取上游 commit SHA')
  return json.sha
}

async function main() {
  console.log(`\n同步 ${OWNER}/${REPO}/${KIT_PATH} → ${OUT_DIR}/\n`)
  const sha = await upstreamSha()
  console.log(`上游 commit: ${sha.slice(0, 12)}`)

  let total = 0
  let copied = 0
  const failures = []

  for (const file of WANTED) {
    try {
      const buf = await ghFetchFile(file)
      total += buf.length
      const dest = path.join(OUT_DIR, file)
      if (!DRY) {
        await mkdir(path.dirname(dest), { recursive: true })
        await writeFile(dest, buf)
      }
      copied++
      console.log(`  ✓ ${file}  ${(buf.length / 1024).toFixed(1)} KB`)
    } catch (e) {
      failures.push(`${file}: ${e.message}`)
      console.log(`  ✗ ${file}  ${e.message}`)
    }
  }

  if (!DRY) {
    await mkdir(OUT_DIR, { recursive: true })
    await writeFile(
      path.join(OUT_DIR, 'VERSION'),
      `source: https://github.com/${OWNER}/${REPO}/tree/main/${KIT_PATH}\n` +
      `commit: ${sha}\n` +
      `synced: ${new Date().toISOString()}\n` +
      `files: ${copied}\n` +
      `bytes: ${total}\n` +
      `note: 不要手工修改本目录；改上游仓库后运行 npm run sync:kit\n`,
      'utf8',
    )
  }

  console.log(`\n${DRY ? '[dry-run] 将' : '已'}同步 ${copied}/${WANTED.length} 个文件，共 ${(total / 1024).toFixed(0)} KB`)
  if (failures.length) {
    console.error(`\n${failures.length} 个文件失败：`)
    for (const f of failures) console.error('  ' + f)
    process.exit(1)
  }
  if (!DRY) {
    console.log('\n下一步：npm run build:font  （生成中文字体子集）')
    console.log('提示：public/kit/fonts/ 下的字体由 build-font-subset.mjs 生成，不在此脚本范围内。')
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
