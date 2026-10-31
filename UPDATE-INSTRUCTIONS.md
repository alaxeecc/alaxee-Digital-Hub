# Alaxee Start v0.4.0 更新说明

本更新在 v0.3.1 稳定版本上增加全局搜索与快速操作。不新增 npm 依赖、不修改 Supabase 数据库、不执行 SQL。

## 需要新增或替换的文件

1. `src/App.vue`：完整替换。
2. `src/components/CommandPalette.vue`：新增文件；若 `src/components` 文件夹不存在，先创建文件夹。
3. `src/pages/HomePage.vue`：完整替换。
4. `src/pages/WorkspacePage.vue`：完整替换。
5. `src/styles/main.css`：完整替换。
6. `CHANGELOG.md`、`README.md`：可选更新文档，不影响程序运行。

请不要替换 `src/lib/layout.ts`、`package.json`、`package-lock.json`、Supabase migrations、环境变量或任何密钥文件。v0.3.1 的模板独立保存逻辑保持不变。

## 部署

提交到 GitHub `main` 分支后，等待 GitHub Actions CI 通过，再确认 Cloudflare Pages 最新 Production 部署成功。

## 验收

- 在首页、工作台、设置页按 `Ctrl+K`（macOS 为 `Cmd+K`）打开搜索面板。
- 点击顶部「搜索或操作」按钮也能打开。
- 登录账号能搜索本账号的快捷入口、待办和笔记；点击入口会打开网站，点击待办/笔记会跳转工作台并定位到对应记录。
- 快速操作可以添加快捷入口、待办和笔记，并定位到相应输入区域。
- 输入任意词语可使用 Google 搜索网页。
- 退出账号后，搜索面板不应继续显示上一个账号的数据。
- 用第二个账号登录，确认搜索结果只属于第二个账号。
- 再检查 v0.3.1 模板保存：三个模板调整后保存，切换、刷新仍各自保留。
