# Alaxee Start（Alaxee 启程页）

当前产品版本：**v0.7.0**。

Alaxee Start 是一个个人浏览器主页与工作台。它把常用网站、天气、时间、待办和笔记放在一个可以自行调整的页面里。

## 当前功能

### 主页与布局

- 提供「融合平衡」「极简」「信息仪表盘」三种主页模板。
- 可以拖动模块调整顺序，也可以隐藏模块、调整模块宽度和页面密度。
- 三种模板分别保存自己的布局；切换模板不会覆盖其他模板的设置。
- 登录用户的布局保存到自己的 Supabase 账户；访客的布局只保存在当前浏览器。

### 快捷入口

- 新增、编辑和删除网站入口。
- 自定义名称、网址、图标和分类。
- 每个入口可以单独设置公开或私人。
- 支持搜索、分类筛选、收藏和最近访问排序。

### 搜索与快速操作

- 点击页面顶部的搜索框，或按 `Ctrl + K`（Mac 为 `Cmd + K`）打开全局命令面板。
- 登录后可以搜索自己的快捷入口、待办和笔记。
- 可以从命令面板快速新增入口、待办和笔记。

### 天气与工作台

- 天气卡片展示当前天气和未来五天预报，包括高低温、降水概率、日出和日落时间。
- 工作台提供待办和笔记管理。
- 待办支持优先级和截止日期；重要笔记可以置顶。
- 首页会展示精选待办和置顶笔记，方便快速回到当天重点。

### 数据备份与恢复

- 在「设置 → 数据备份与恢复」中，可以将个人资料、外观设置、公开主页配置、全部快捷入口、待办和笔记导出为 JSON 文件。
- 备份文件最大 5 MB，每类记录最多 5000 条；备份在浏览器本地生成，不会把文件上传到其他存储服务。
- 恢复前会检查文件版本、数据格式和账号标识；只允许恢复到生成备份时的同一个账号。
- 恢复采用合并方式：备份中相同 ID 的记录会按备份内容更新，当前存在但备份中没有的记录不会删除。
- 公开主页开关和快捷入口公开/私人标记也包含在备份中，恢复前请确认这些权限状态。
- 备份文件可能包含私人网址、笔记和公开资料配置，请像保管私人文件一样妥善保管。登录密码、Supabase 密钥和认证会话不会导出。

## 技术组成

- 前端：Vue 3、TypeScript、Vite
- 登录与数据：Supabase Auth、PostgreSQL、Row Level Security（行级安全策略）
- 网站托管：Cloudflare Pages
- 代码仓库与自动检查：GitHub、GitHub Actions
- 天气数据：Open-Meteo

## 本地运行（开发者使用）

需要 Node.js 22.16 或更新版本，以及 npm 10 或更新版本。

1. 将 `.env.example` 复制为 `.env.local`。
2. 在 `.env.local` 中填写 Supabase 项目地址和 Publishable Key：

```env
VITE_SUPABASE_URL=https://你的项目编号.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=你的PublishableKey
```

3. 安装依赖并启动开发服务器：

```bash
npm ci
npm run dev
```

生成正式部署文件：

```bash
npm run build
```

构建产物会放在 `dist/` 文件夹。

**安全提醒：** `VITE_` 开头的变量会进入浏览器前端，不能放 Supabase Secret Key、旧版 `service_role` 密钥、数据库密码或 Cloudflare 密钥。`.env.local` 不应上传到 GitHub。

## 自动检查与测试

提交代码后，GitHub Actions 会自动执行：

1. `npm test`：运行项目自带的自动化测试。
2. `npm run build`：执行 TypeScript 检查并生成正式构建文件。

只有自动测试和构建都通过，才算通过 CI。测试使用 Node.js 自带的测试工具，不需要额外安装测试框架。

在本地手动运行时：

```bash
npm test
npm run build
```

## Supabase 与数据安全

- 用户的私人入口、待办、笔记和个人设置由 Supabase 行级安全策略隔离。
- 收藏和最近访问记录保存在现有 `user_settings.layout` JSONB 数据中，不需要新建数据库表。
- 三套主页模板保存在同一设置字段的独立配置中，收藏/访问偏好放在单独的 `workspace` 子字段，不会覆盖布局配置。
- 本项目已有数据库的情况下，不要因为更新前端而重复执行初始 SQL。
- 公开主页默认不应公开私人资料；只有明确设为公开的内容才允许匿名访客查看。
- 数据恢复使用当前登录用户的账号 ID，并由现有 Supabase 行级安全策略再次校验；备份文件中的 `user_id` 不会被信任。

## Cloudflare Pages 部署设置

Cloudflare Pages 项目使用以下构建设置：

- 框架预设：Vue 或 Vite
- 构建命令：`npm run build`
- 输出目录：`dist`
- 根目录：`/`
- `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_PUBLISHABLE_KEY`：Preview 和 Production 环境都需要设置

新版本应先部署到 `alaxee-start.pages.dev` 并完成必要验收。在新站稳定接管前，不要覆盖旧站 `alaxee.cc`，也不要删除仍在使用的旧 Cloudflare Worker、KV 或 D1 资源。

## 版本说明

具体版本变化请查看 [CHANGELOG.md](./CHANGELOG.md)。面向使用者的当前版本更新说明请查看 [RELEASE-NOTES.md](./RELEASE-NOTES.md)。更新步骤请查看 [UPDATE-INSTRUCTIONS.md](./UPDATE-INSTRUCTIONS.md)。

> 说明：`package.json` 中的版本号暂时保留为 `0.1.1`，是为了兼容仓库中已经提交的 `package-lock.json`。产品功能版本以更新记录中的版本号为准。更新时不要随意替换或删除 `package-lock.json`。
