# v0.6.1 修复包操作说明

这是针对 v0.6.0 CI 报错的修复包。你已经提交过 v0.6.0 的更新，因此**不用重新上传整套 v0.6.0 文件，也不要重做之前的更新**。

## 只需要替换这 6 个文件

在 GitHub 仓库中找到下面文件，打开编辑，删除原内容，再粘贴修复包里同名文件的全部内容：

1. `src/lib/workspace-preferences.ts`（修复本次构建错误）
2. `tests/workspace-preferences.test.mjs`（增加回归测试）
3. `README.md`（完整中文说明）
4. `CHANGELOG.md`（中文版本更新记录）
5. `RELEASE-NOTES.md`（中文版本说明）
6. `UPDATE-INSTRUCTIONS.md`（中文操作说明）

全部文件替换完成后，一次性提交到 `main` 分支即可。

## 这次报错是怎么修复的

原代码在 `selectFocusTodos` 函数中声明了 `now` 参数，但函数内部没有使用它。项目启用了 TypeScript 的 `noUnusedParameters` 检查，因此构建失败。

本次直接从函数参数中删除这个未使用的参数。当前函数只按待办优先级和截止日期排序，不需要当前时间；日期是否逾期由 `formatDueDate` 单独负责。

## 不要修改这些内容

- 不要修改 `package.json` 或 `package-lock.json`。
- 不要修改 `src/lib/layout.ts`。
- 不要修改 Supabase 数据库或运行 SQL。
- 不要修改 `.env` 文件、Cloudflare 环境变量或 Pages 构建设置。

## 提交后会自动检查什么

GitHub Actions 会自动运行：

1. `npm test`：运行全部自动化测试。修复后应有 21 项测试。
2. `npm run build`：执行完整 TypeScript 检查和 Vite 生产构建。

两步全部成功后，Cloudflare Pages 会自动部署。你不需要重新逐项测试 v0.6.0 的功能。

如果 CI 仍然失败，请把 Actions 页面中第一个红色失败步骤的完整错误信息发给我。
