# v0.8.0 更新操作说明｜个人入口与轻量交互

本次更新包含两项体验改进：一次性导入你自己的常用入口；从全局命令面板快速新增内容时，不再离开当前页面。

## 一、需要替换的已有文件

请在 GitHub 仓库中打开相应文件，点击编辑，**全选并替换成更新包中同路径文件的完整内容**，然后提交。

| 仓库路径 | 操作 |
|---|---|
| `src/App.vue` | 替换 |
| `src/components/CommandPalette.vue` | 替换 |
| `src/pages/HomePage.vue` | 替换 |
| `src/pages/WorkspacePage.vue` | 替换 |
| `src/styles/main.css` | 替换 |
| `README.md` | 替换 |
| `CHANGELOG.md` | 替换 |
| `RELEASE-NOTES.md` | 替换 |
| `UPDATE-INSTRUCTIONS.md` | 替换 |

## 二、需要新增的文件

在 GitHub 仓库中选择「Add file → Create new file」，按下面完整路径创建文件，再粘贴对应内容。

| 新文件路径 | 用途 |
|---|---|
| `src/components/QuickActionModal.vue` | 全局快速新增弹窗 |
| `src/components/PersonalShortcutsImport.vue` | 个人入口导入窗口 |
| `src/lib/personal-shortcuts.mjs` | 个人入口清单、网址去重与导入数据处理 |
| `src/lib/personal-shortcuts.d.mts` | 个人入口工具的 TypeScript 类型声明 |
| `src/lib/quick-actions.mjs` | 快速新增内容校验与数据组装 |
| `src/lib/quick-actions.d.mts` | 快速操作工具的 TypeScript 类型声明 |
| `tests/personal-shortcuts.test.mjs` | 个人入口导入自动化测试 |
| `tests/quick-actions.test.mjs` | 快速操作自动化测试 |

## 三、不要修改的内容

- 不要替换 `package.json` 或 `package-lock.json`。
- 不要替换 `src/lib/layout.ts`、`src/lib/workspace-preferences.ts` 或 `src/lib/backup-utils.mjs`。
- 不要修改 `.env` 文件、Cloudflare Pages 环境变量或 Supabase 密钥。
- 不需要执行 SQL，不需要新增数据库表或修改 RLS 策略。

## 四、提交后自动检查

GitHub Actions 会自动运行 `npm test` 和 `npm run build`。本次更新会被现有 `tests/*.test.mjs` 自动测试命令纳入，不需要修改工作流。CI 通过后，Cloudflare Pages 会自动部署。

## 五、部署后你只需要做的一次操作

登录你的个人账号，打开「工作台」，在「我的快捷入口」区域点击「导入我的个人入口」。检查列表中是否是你希望加入的地址，默认勾选全部；你也可以取消某一项，再点击「导入选中的入口」。

导入后六个入口会像普通快捷入口一样出现。系统会跳过已经存在的网址；新入口全部默认为私人，不会公开。之后可在普通入口编辑器里自行更改名称、分类或公开状态。

快速操作弹窗属于当前页面的轻交互，不需要单独进行一轮测试；相关网址、安全协议、数据长度、优先级和账号绑定已由自动化测试覆盖。
