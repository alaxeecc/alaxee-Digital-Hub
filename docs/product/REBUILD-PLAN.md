# ALAXEE Digital Hub — 重建方案 v2

> 状态：**PROPOSAL / 等待批准**。批准前不改任何代码。
> v2 变更：接入 `alaxee-kit` 设计系统（owner 提供），因此阶段 2 从「自己造设计系统」改为「接入 kit」，工作量大幅下降。
> Owner 决策：对外产品（保留注册/公开主页/分享）；4 套视觉必须保留；先出文档后动手。

---

## 0. v2 的三个关键变化

**变化一：设计系统不用造了。**
`alaxee-kit` 已经把最贵的三件事做完了：**design tokens**（tokens.css / tokens.json / tailwind preset）、**无框架 UI 组件库**（alaxee-ui.css 42KB + ui.js，30 多个组件，Vue 可直接用 class）、**完整品牌资产**（四时段动画图标、logo、favicon、PWA manifest、思源宋体）。这与本方案 §3 的目标架构几乎完全一致——因此原计划的「1 周自建 tokens + 组件」直接取消。

**变化二：产品灵魂要换。**
原方案假设「4 套氛围预设」是差异化资产。kit 提供了更强的版本：**界面跟着时间走**——守夜/破晓/晨曦/白昼四时段，图标、配色、动效节奏全自动切换。这比「用户去设置里挑一套」高级得多，也更符合「打开就被打动」。

**变化三：现有视觉资产必须整体淘汰。**
当前 Logo 是 X 形 + 金/紫/青渐变，kit 是棱镜四角星 + 玫瑰/蜜桃/晨金。当前 CSS 的 `--accent: #7c9cff`（蓝紫）与 kit 的 `#C8548B`（玫瑰）完全不同的色系。**两套视觉不可能共存**，必须二选一——这一步等于把「六层补丁」整体推倒，与方案原本的意图相同，但有了明确的替代品。

---

## 1. 现状体检（可复核事实）

| 指标 | 现状 | 健康值 |
|---|---|---|
| CSS | **7,808 行 / 300 KB / 7 个文件**（5 个是补丁） | ~1,500 行 / 1-2 个 |
| `:root` 声明块 | 369 | 5（kit 用 4 主题 + 1 基础） |
| 设计变量 | 18 | kit 已有 60+ |
| 响应式断点 | 26 种 | 3 种 |
| `!important` | 34 | 0 |
| `#app .app-shell-home` 前缀 | 347 | 0（scoped） |
| 死 CSS（组件零引用） | 120 处（`shortcut-widget` 72、`personal-service-*` 48） | 0 |
| 中文字体 | **无**（只有系统字体） | kit 自带思源宋体 |
| 测试 | 257 条，其中 **21 个文件只 grep 源码**，当前 14 红 | 全部行为测试 |
| git 历史 | **1 个 commit** | 持续提交 |

**为什么「越改越烂」**：7 个样式文件按时间叠加，后 5 个靠 `#app` 前缀和 `!important` 覆盖前 4 个，覆盖顺序（`main.ts` 的 import 顺序）成了隐性契约。任何修改都可能在 4 个文件里同时失效；而 21 个 grep 测试既拦不住布局塌陷，又会因为改缩进而变红——**信号全是噪音**。

---

## 2. 目标形态

### 2.1 设计系统：以 alaxee-kit 为唯一事实来源

```
public/kit/                      ← vendor 自 alaxee-Proxy/alaxee-kit
  tokens/tokens.css
  ui/alaxee-ui.css  ui/alaxee-ui.js
  fonts/            ← 需 subset（见 §2.3 警告）
  brand/icons/      ← 四时段 animated + static（按需，不全量）
  brand/logo/       ← logo-h-light/dark.svg
  brand/web/        ← favicon / apple-touch-icon / manifest
```

**同步方式**：`scripts/sync-kit.mjs` 从 GitHub 拉取指定版本的文件到 `public/kit/`，并记录上游 commit SHA 到 `public/kit/VERSION`。这样升级 kit 是一条命令，且仓库自身可独立构建（不依赖跨仓库构建）。

**用法**：`<html data-ax-theme="auto" data-ax-motion>`，Vue 组件直接写 `class="ax-btn ax-btn--dawn"`，`import` 一次 `alaxee-ui.js` 拿到 `window.AX`（时段图标、主题切换、toast、modal）。

### 2.2 「4 套视觉」的最终形态

owner 要求保留 4 套。kit 提供两套正交的四分组，我建议**同时用**：

| 维度 | 内容 | 触发方式 |
|---|---|---|
| **时段（自动）** | 守夜 `night` / 破晓 `day` / 晨曦 `morning` / 白昼 `noon` | 按本地时间自动切换，图标 + 背景 + 呼吸节奏随之变化 |
| **主题（手动）** | `xi` 曦·晨粉 / `dusk` 暮·梅子 / `glass` 磨砂玻璃 / `alaxee` V11 夜空 | 用户可锁定，或 `auto`（19–5 点 dusk，其余 xi） |

这样「4 套视觉」不仅保留，而且从「4 个静态皮肤」升级为「4 主题 × 4 时段 = 16 种组合」。**建议默认 `auto`**，让产品一打开就呈现当前时段的样子。

**需要 owner 决策（§6.1）**：是采用 kit 的色调（玫瑰/蜜桃/晨金，浅色为主），还是保留现有深色蓝紫为主？这决定首页第一眼的观感，也决定 4 套主题的默认值。

### 2.3 ⚠ 字体是性能陷阱，必须先解决

kit 的中文字体是完整思源宋体：

```
serif-sc-400.woff2  1,509,736 B  (1.44 MB)
serif-sc-600.woff2  1,529,908 B  (1.46 MB)
serif-latin-*.woff2    18 KB × 2
```

**合计约 3 MB。** 这是一个「打开即用」的起始页——3MB 字体足以让首屏从 0.5 秒变成 3 秒，与产品目标直接冲突。

**解决方案（必做，非可选）**：
1. 用 `pyftsubset` 对站点实际用到的中文做子集化（首页 + 设置 + 工作台 + 公开页的文案），预计 **80–150 KB**；
2. 子集外字符走 `font-display: swap` + 系统宋体兜底（kit 的 `--ax-serif` 已含 `Songti SC` / `STSong`）；
3. 只在标题/问候语/「她说的话」用宋体，正文用 `--ax-font`（系统黑体）；
4. 加一条构建期检查：`public/kit/fonts` 总体积超 300 KB 则构建失败。

这一条如果忽略，整个重建的性能收益会被字体吃掉。

### 2.4 产品定位（沿用 v1，微调）

> **一个有晨昏感的个人网络入口。**
> 打开时它就是你此刻的时间与天气；30 秒内导入书签，之后只剩「打开即用」。
> 差异点 = **随时间的氛围 + 零摩擦**。

| 核心 | 次要 | 冻结（代码留、UI 移除） |
|---|---|---|
| 时段/主题系统（kit） | 待办 / 笔记（仅 Workspace） | Cloudflare 流量面板 |
| 书签：导入 + 搜索 + 分类 | 公开主页（改为「收藏页」） | 三模板 + 全局布局编辑器 |
| 搜索（4 引擎） | 壁纸自定义 | 每卡宽度拖拽 |
| 天气（记住城市） | 备份/恢复 | 公共资源目录 |

---

## 3. 技术契约（写进 CI）

| 约束 | 阈值 | 现状 |
|---|---|---|
| 全局样式总量 | ≤ 1,500 行（含 kit 引用，不含 kit 本体） | 7,808 |
| 组件 scoped 样式 | ≤ 150 行/组件 | — |
| `!important` | 0 | 34 |
| 裸 `#app` 选择器 | 0 | 347 |
| 断点种类 | 3（640 / 900 / 1200） | 26 |
| `:root` 块 | 仅 kit 的 5 个 | 369 |
| 字体总体积 | ≤ 300 KB | 3 MB（若直接引入） |
| 死选择器 | 0（构建期检查：样式表内选择器必须能在 `src/` 找到对应 class） | 120 处 |

---

## 4. 分阶段计划（v2 工期）

每阶段结束必须：`npm test` 全绿 + `npm run build` 通过 + 首页可打开 + 3 视口截图无异常。每阶段一个 commit，随时可停。

### 阶段 0 — 止血与护栏（1 天）

| # | 任务 | 说明 |
|---|---|---|
| 0.1 | 打 tag `v0.1-baseline` | 唯一可回退点 |
| 0.2 | 删 120 处死 CSS | 少 120 个干扰源 |
| 0.3 | 修 8 条「测试写错」的红测试 | 恢复绿灯基线 |
| 0.4 | 结算 4 条真回归（§5.1） | 契约唯一化 |
| 0.5 | 建 `npm run qa:local`：3 视口截图 | **第一次真正看见页面** |
| 0.6 | 写 `ARCHITECTURE.md`：禁止新增第 8 个全局样式文件 | 阻止 AI 继续叠加 |
| 0.7 | 恢复门禁：CI 账单 或 本地 `npm run verify` | 门禁复活 |

### 阶段 1 — 接入 kit（2–3 天，原计划 1 周）★ 新增

| # | 任务 | 说明 |
|---|---|---|
| 1.1 | `scripts/sync-kit.mjs` + vendor `public/kit/` | 一条命令升级上游 |
| 1.2 | 字体子集化 → ≤150 KB | §2.3 |
| 1.3 | 换 logo / favicon / apple-touch-icon / manifest | 用 kit `brand/web/` |
| 1.4 | `<html data-ax-theme="auto">` + `AX` 脚本接入 | 时段图标自动切换 |
| 1.5 | 先只改 **Home 一个页面**：用 kit 组件替换旧样式 | 验证可行性，不动其他页 |
| 1.6 | 对比截图（改造前/后） | 有证据 |

**验收**：首页在 4 个时间段（模拟时间）下显示不同氛围；首页 JS+CSS+字体首屏 < 250 KB gzip。

### 阶段 2 — 全站迁移（3–4 天，原计划 1 周）

| # | 任务 |
|---|---|
| 2.1 | Workspace → kit 组件 + scoped 样式 |
| 2.2 | Settings → kit 表单组件（ax-switch / ax-seg / ax-range 正好覆盖现有设置项） |
| 2.3 | Auth / Public → kit |
| 2.4 | **删除** `home-redesign.css` / `workspace-redesign.css` / `secondary-pages-redesign.css` / `interaction-craft.css` / `visual-materials.css` |
| 2.5 | `main.css` + `layout-system.css` 收敛为 `base.css`（≤300 行） |
| 2.6 | 移除旧 `--accent` / `--preset-*` 等 18 个变量，全部指向 `--ax-*` |

**验收**：全站样式中我们自己写的 ≤ 1,500 行；`!important` = 0；`#app` = 0；5 个补丁文件消失。

### 阶段 3 — 产品体验（2–3 天）

| # | 任务 |
|---|---|
| 3.1 | Onboarding：注册 → 自动按时间选主题 → 导入书签（3 种方式）→ 进入首页 |
| 3.2 | 首页信息层级：Hero/时钟 → 搜索 → 书签（4+查看全部）→ 天气 |
| 3.3 | 主题切换器上首页（4 个色点 + auto） |
| 3.4 | 公开主页改「收藏页」，复用 kit 与同一主题 |
| 3.5 | 布局编辑器降级为 3 模板一键切换 |

**验收**：新账号注册到看到自己书签 ≤ 60 秒。

### 阶段 4 — 验证层与收尾（3–4 天）

| # | 任务 |
|---|---|
| 4.1 | 删掉 21 个 grep 测试中无价值部分（约 60%） |
| 4.2 | 纯逻辑补真单测：`layout.ts` / 视觉偏好 / 备份 |
| 4.3 | 6 条浏览器冒烟：登录 / 首页 / 加书签 / 换主题 / 公开页 / 无 console 错误 |
| 4.4 | 视觉基线：4 主题 × 2 视口 = 8 张快照 |
| 4.5 | 品牌统一（`index.html` / `package.json` / README / router title） |
| 4.6 | 补 `0001_initial_schema.sql`、语义化版本、CHANGELOG |

**总工期：约 11–15 个工作日**（v1 预估 17–22 天，kit 省下约 6 天，字体子集化 +1 天）。

---

## 5. 必须先决策的技术问题

### 5.1 两条互相矛盾的测试（阻塞 0.4）
一个要求启动屏障等头像/壁纸，另一个明令禁止。**建议**：启动不等私有媒体，同步修改焦点契约（焦点不应依赖头像加载）。

### 5.2 桌面「一屏锁死」（阻塞 2.1）
`height:100dvh; overflow:hidden` + `.home-view` 最小 780px，在 900px 高视口下可用仅 708px，差 72px 且自动压缩无第三档兜底。当前环境装不了 Chromium，**未能真机验证**。**建议**：改为内容驱动，删掉一屏锁与自动压缩（省约 200 行 JS）。

### 5.3 `layout.ts` 静默覆盖用户偏好
实测：用户把 weather 隐藏后，归一化会把它改回 `visible:true`。**建议**：把 `visible` 纳入「未改动默认」指纹比较 + 补单测。

### 5.4 数据库：已核实，情况比预想严重

| 项目 | 状态 | 迁移历史 | 结论 |
|---|---|---|---|
| `Alaxee-start` `kystcwxlqqzgjbdhdmap` | 已重启，DB `ACTIVE_HEALTHY` | **空（0 条）** | 见下 |
| `alaxee-momory` `tctpvythljtfetyeyelc` | 健康 | `pi_cloud_v1`…`pi_exam_scores` | 与本项目无关 |

**发现**：`Alaxee-start` 的**迁移历史是完全空的**，而代码依赖 `bookmarks / todos / notes / user_settings / profiles` 等表，且会调用 `get_public_page` / `get_public_bookmarks` 两个 RPC。

两种可能：
- (a) 表是当初在 Dashboard 手工建的，从未记录迁移 → 表可能还在；
- (b) 表根本不存在（从未建成或已丢失）→ 代码一上线就全报错。

此刻 REST / Auth / Storage 仍是 `UNHEALTHY`（项目刚重启，服务还在恢复），**无法查表结构**。等它就绪后我会立刻核实并告知。

**无论哪种情况，`0001_initial_schema.sql` 都必须补齐**（仓库现在缺这个文件，`supabase/README.md` 却在引用它），这是仓库无法从零部署的硬伤。**我不会在你确认前对数据库做任何写操作。**

### 5.5 品牌名冲突
kit 的 logo 是「远黛 / YUANDAI」，README 写「Alaxee 曦 · 品牌与界面套件」，`HISTORY.md` 说图标来自「ALAXEE V11（阿拉曦的'曦'）」。本仓库叫 `ALAXEE Digital Hub`，但 `index.html` 还是 `Alaxee Start`，Logo 里还挂着已被废弃的 `START` 后缀。

三处不一致，需 owner 给一个最终口径（§6.2）。

---

## 6. 请批准 / 请回答

### 6.1 视觉方向（决定第一眼观感）
- **A**：完全采用 kit 的玫瑰/蜜桃/晨金，默认 `auto`（白天浅色，夜里暮·梅子）——最贴近 kit 设计意图
- **B**：采用 kit，但默认锁 `dusk`（暮·梅子深色）——保留现在「深色为主」的观感
- **C**：采用 kit 组件与结构，但把主色调从玫瑰改成其他（需重新出 tokens）

**我的建议：A。** 理由是 kit 的呼吸节奏、光晕、四角星都是围绕浅色晨光调的，套到深色底上会损失大部分质感；而且「打开是你此刻的时间」正是差异化所在。

### 6.2 品牌名
`ALAXEE` / `ALAXEE Digital Hub` / `远黛 YUANDAI`？logo 只有 `远黛` 一套现成资产。若要 `ALAXEE` 字样，可用 kit 里的 `tools/make_logo.py`（需要 python + fonttools 环境，我可以试）生成同风格 logo。

### 6.3 是否批准按 0 → 1 → 2 → 3 → 4 推进？
批准后我立刻做**阶段 0**，并把 `qa:local` 截图给你看。

### 6.4 数据库
`Alaxee-start` 里的表和数据还要不要？如果当初没建成，我按代码实际依赖反推出完整的 `0001_initial_schema.sql`（含 RLS 与两个 RPC），交给你审后再执行——**不擅自跑**。
