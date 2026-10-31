# Alaxee Start

**Alaxee Start 是一个属于自己的浏览器起始页和个人工作台。** 它将快捷入口、天气、待办、笔记和个人设置放在同一个空间里，并支持多账号数据隔离。

当前开发部署地址：`https://alaxee-start.pages.dev`

正式旧站 `https://alaxee.cc` 暂时保持独立，不会因为开发版本更新而自动切换。

## 当前功能

- 三套主页模板：融合平衡、极简、信息仪表盘；每套模板可以独立保存模块顺序、显示状态、宽度和密度。
- 快捷入口管理：新增、编辑、删除、分类、搜索、公开/私人设置、收藏和最近访问。
- 个人入口导入：可一次性导入 Pan、Status、Img、Node、Usage 和 GitHub；新导入入口默认私人。
- 工作台：待办、优先级、截止日期、笔记、置顶内容和摘要。
- 全局命令面板：使用 `Ctrl + K`（macOS 使用 `Cmd + K`）搜索内容或快速新增入口、待办和笔记。
- 天气：当前天气和未来预报。
- 数据备份与恢复：将个人资料、设置、快捷入口、待办和笔记导出为 JSON，并恢复到同一个账号。
- 账号隔离和公开主页：每个账号的数据由 Supabase RLS 隔离；公开主页默认关闭，快捷入口逐条控制公开权限。

## v0.9.0 本次更新

- 统一暗色和浅色主题的色彩、卡片、排版、间距和交互状态，减少过去单调、层级不清的问题。
- 修复原生下拉框在部分主题/浏览器中出现白底白字的问题，明确设置控件与选项的前景色、背景色和系统配色方案。
- 顶部账号入口改为可展开菜单，提供个人资料与设置、工作台和退出登录入口。
- 头像支持直接选择本地图片，自动裁切为正方形并压缩；不再要求用户填写图片 URL。头像保存到现有资料字段，无需新建 Storage 桶或修改数据库。
- 资料保存后刷新顶部账号头像和显示名称。

## 技术架构

- 前端：Vue 3、TypeScript、Vite。
- 认证与数据：Supabase Auth、PostgreSQL、Row Level Security（RLS）。
- 部署：GitHub 私有仓库、GitHub Actions、Cloudflare Pages。
- 天气：Open-Meteo。

## 安全与隐私约定

- Supabase Publishable Key 可以通过前端环境变量使用；任何 `sb_secret` 密钥、数据库密码都不能放进前端或提交到 GitHub。
- 私人入口默认不公开；新导入的六个个人入口也全部默认为私人。
- 备份文件可能包含私人网址、笔记和头像，请妥善保管，不要公开分享。
- 公开主页只有在用户主动启用后才对外可见。

## 本地环境变量

复制 `.env.example` 为 `.env.local`，填入项目自己的 Supabase URL 和 Publishable Key。`.env.local` 不应提交到 GitHub。

```env
VITE_SUPABASE_URL=https://你的项目.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=你的_publishable_key
```

## 常用命令

```bash
npm install
npm test
npm run typecheck
npm run build
npm run dev
```

## 更新原则

1. 优先在 `alaxee-start.pages.dev` 验证，旧站 `alaxee.cc` 不随开发自动变更。
2. 每次提交由 GitHub Actions 自动运行单元测试、TypeScript 检查和 Vite 生产构建。
3. 没有明确需要时，不修改数据库结构、RLS 策略、环境变量或依赖锁文件。
4. 简单操作优先使用当前页面内的弹窗或侧边面板；复杂管理内容才进入独立页面。
5. 面向项目使用者的说明文档默认使用中文。
