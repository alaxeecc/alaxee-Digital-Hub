# v0.7.0 更新操作说明｜数据备份与恢复

本次新增个人数据备份和合并恢复。更新包只涉及设置页面、备份工具、样式、自动化测试和中文文档。

## 一、需要替换或新增的文件

请在 GitHub 仓库中按路径操作。已有文件选择编辑并全量替换；标注「新增」的文件使用 `Add file → Create new file` 创建。

| 仓库路径 | 操作 |
|---|---|
| `src/pages/SettingsPage.vue` | 替换 |
| `src/styles/main.css` | 替换 |
| `README.md` | 替换 |
| `CHANGELOG.md` | 替换 |
| `RELEASE-NOTES.md` | 替换 |
| `UPDATE-INSTRUCTIONS.md` | 替换 |
| `src/lib/backup-utils.mjs` | 新增 |
| `src/lib/backup-utils.d.mts` | 新增 |
| `tests/backup-utils.test.mjs` | 新增 |

## 二、不要修改的内容

- 不要修改 `package.json` 或 `package-lock.json`。
- 不要修改 `src/lib/layout.ts`、`src/lib/workspace-preferences.ts` 或天气模块。
- 不要修改 `.env` 文件、Cloudflare Pages 环境变量或 Supabase 密钥。
- 不需要执行 SQL，不需要新增数据库表或修改 RLS 策略。

## 三、提交后自动检查

GitHub Actions 会自动执行：

1. `npm test`：运行现有全部自动化测试，以及本次新增的备份测试。
2. `npm run build`：执行 TypeScript 检查和 Vite 正式构建。

两项均通过后，Cloudflare Pages 会自动部署。

## 四、唯一需要的真实环境验证

请使用测试账号，不要用重要数据做第一次测试：

1. 在「设置 → 数据备份与恢复」点击「导出完整备份」，确认下载了 JSON 文件。
2. 删除一条专门用于测试的快捷入口、待办或笔记。
3. 选择刚才的备份文件，确认页面识别出账号和记录数量。
4. 点击「确认合并恢复」，确认刚删除的测试记录重新出现。

这一次测试同时覆盖浏览器文件下载、文件读取、账号校验及 Supabase 恢复权限。正常使用后不需要每次更新都重复做这套流程。

## 五、数据恢复规则

恢复只接受生成备份时使用的同一个账号。备份中与当前记录 ID 相同的内容会被备份覆盖；备份里没有的当前数据不会删除。公开主页开关和快捷入口公开/私人状态也会恢复成备份时的状态。

如果恢复中途遇到错误，已完成的数据组不会自动回滚。排除错误后可用同一份文件重试；系统按记录 ID 合并，不会重复创建相同记录。备份文件可能包含私人资料和笔记，请妥善保管。
