# 架构约束（Architecture Contract）

> 本文是**硬性约束**，不是建议。任何代码改动（包括 AI 生成的）都必须满足。
> 起因：2026-11 之前的改造采用「每轮新开一个全局样式文件去覆盖旧文件」的方式，
> 导致 7 个样式表 / 7,808 行 CSS 互相打架，无法安全修改。
> 详细背景与重建计划见 [`docs/product/REBUILD-PLAN.md`](product/REBUILD-PLAN.md)。

---

## 一、禁止做的事

| # | 禁止 | 原因 | 现状 |
|---|---|---|---|
| 1 | **新增全局样式文件**（`src/styles/` 下第 8 个） | 每个新文件都是对旧文件的一次覆盖，覆盖顺序变成隐性契约 | 已有 7 个，只允许减少 |
| 2 | **使用 `!important`** 压制其他规则 | 说明选择器优先级已经失控 | 现有 34 处，只允许减少 |
| 3 | **用 `#app .app-shell-home` 这类长前缀堆叠优先级** | 同上 | 现有 347 处，只允许减少 |
| 4 | **引入新的响应式断点** | 已有 26 种断点，无法穷举测试 | 只允许 640 / 900 / 1200 |
| 5 | **在组件里写全局样式** | 样式必须 `scoped`，否则继续污染全局 | — |
| 6 | **用「读源码字符串」的方式写测试** 验证 UI 行为 | 改缩进就红、布局塌了却绿，是假信号 | 21 个文件仍属此列，逐步替换 |
| 7 | **在 PR 里用「远程 readback 通过」作为验证证据** | 只能证明字符串存在，不能证明代码能跑 | — |

---

## 二、目标约束（随重建逐步收紧）

| 指标 | 当前 | 阶段 2 目标 | 最终目标 |
|---|---|---|---|
| 全局样式（自己写的，不含 vendor） | 7,175 行 | ≤ 3,000 | ≤ 1,500 |
| `!important` | 34 | ≤ 10 | 0 |
| 裸 `#app` 选择器 | 347 | ≤ 100 | 0 |
| 响应式断点种类 | 26 | 6 | 3 |
| `:root` 声明块 | 369 | 20 | 5（kit 的 4 主题 + 1 基础） |
| 每组件 scoped 样式 | 无上限 | ≤ 300 行 | ≤ 150 行 |
| 中文字体体积 | 0（尚未引入） | ≤ 300 KB | ≤ 150 KB |
| 死选择器（组件中无对应 class） | 0（已清理 127 条规则） | 0 | 0 |

---

## 三、样式分层（当前过渡期）

加载顺序即优先级，`main.ts` 中的 import 顺序是契约：

```
1. main.css                  基础重置、排版、旧版组件
2. layout-system.css         网格与页面级布局、Home 一屏策略
3. visual-materials.css      材质与壁纸
4. interaction-craft.css     指针光晕、动效签名
5. home-redesign.css         Home 专属（Spatial Life）
6. workspace-redesign.css    Workspace 专属
7. secondary-pages-redesign.css  Settings / Auth / Public 专属
```

**规则**：任何新样式都应写进已有的层；层内优先级靠**就近原则**，不靠叠加前缀。
阶段 2 完成后，上述 5–7 会被删除，2–4 会合并进 `base.css`，1 会被 `tokens.css` + `base.css` 取代。

---

## 四、验证要求（每次改动）

```bash
npm test          # 必须 257+ 全绿，且新增测试必须是行为测试
npm run build     # 必须通过（含 vue-tsc 严格类型检查）
```

**合并前必须提供**：上述两条命令的**本地实际执行输出**。
不接受「源码 readback 通过」「CI 未触发」「推理上应该没问题」作为验证。

> ⚠️ 已知阻塞：GitHub Actions 因账单问题近 20 次 run 全部未启动（`The job was not started
> because recent account payments have failed`）。在恢复前，`npm test && npm run build`
> 是本仓库唯一有效的门禁，必须人手执行并在 PR 中贴出结果。

---

## 五、数据库

- `supabase/migrations/0001_initial_schema.sql` 已从线上实际结构反向导出并补齐（2026-12-08）。
- 任何 schema 改动都必须**新增迁移文件**，不得直接改 Dashboard——否则仓库与线上再次脱节。
- 未经所有者明确授权，不得执行任何写操作（`INSERT`/`UPDATE`/`DELETE`/DDL）。

---

## 六、设计系统

外部设计套件：`alaxeecc/alaxee-Proxy → alaxee-kit`（tokens / UI / 图标 / logo / 字体）。

- 阶段 1 起以 vendor 方式复制进 `public/kit/`，由 `scripts/sync-kit.mjs` 同步上游版本。
- **不得**手工修改 `public/kit/` 内文件；要改就改上游仓库再同步。
- 界面配色、圆角、动效节奏一律使用 `--ax-*` 变量，不再新增自定义颜色变量。

## 视觉验证：`scripts/visual-check.mjs`

**问题**：CI 与本沙箱都没有浏览器。`e2e/visual-qa.spec.ts` 写了 64 个用例，
但 Playwright 的浏览器下载被网络策略拦截，等于「写得对、跑不了」。
后果很严重：阶段 1 曾出现「kit 已接入、字体已子集化，但页面视觉毫无变化」
却无人发现的情况——因为没有任何环节**真的看过页面**。

**解法**：用 npm 分发链拿 Chromium。`@sparticuz/chromium` 把无头浏览器
二进制打包在 npm 包内（原面向 AWS Lambda），配套 al2023 压缩包内含
NSS/NSPR 动态库。解压后 `LD_LIBRARY_PATH` 一挂即可运行：

```bash
node scripts/visual-check.mjs setup     # 一次性准备（约 4 秒）
node scripts/visual-check.mjs           # 三视口 × 四预设截图
node scripts/visual-check.mjs --viewport=laptop --theme=xi
```

- 浏览器**不进** `package.json`，只装到 `/tmp/alaxee-visual`；
- 截图默认落 `/tmp/alaxee-shots`，避免几十 MB 的 PNG 进 Git；
- 沙箱缺中文字体时，把 OTF 放进 `~/.fonts/` 即可（Chromium 内置
  fontconfig，会扫家目录），否则中文全部渲染成方框。

**硬规则**：凡改动视觉，提交前必须至少看过一张 1440px 截图。
拒绝「凭源码想象界面」——那正是本次返工的起因。
