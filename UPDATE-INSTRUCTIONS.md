# Alaxee Start v0.9.4 更新操作说明

本次是 v0.9.3 的针对性修复包，主要解决头像工具函数缺失和主页卡片布局问题。

## 一、替换 3 个文件

在 GitHub 仓库中打开以下文件，使用更新包内同路径文件的完整内容替换：

1. `src/lib/avatar-utils.mjs`
2. `src/lib/avatar-utils.d.mts`
3. `src/styles/main.css`

每个文件都要全选旧内容后完整替换，不要只粘贴局部代码。

## 二、新增 2 个自动测试文件

在 GitHub 仓库的 `tests` 文件夹中新增：

1. `avatar-utils-exports.test.mjs`
2. `home-layout-regression.test.mjs`

## 三、提交并检查 CI

提交到 `main` 分支。GitHub Actions 会运行测试和项目构建。

## 本次不需要操作

- 不需要再次运行 Supabase SQL。
- 不需要修改数据库或 Storage 权限。
- 不需要修改 `package.json` 或 `package-lock.json`。
- 不需要修改 `App.vue`、`SettingsPage.vue` 或 `HomePage.vue`。
- 不需要修改 Cloudflare 环境变量。

## 部署后只需关注

1. CI 是否通过。
2. 首页时间数字是否完整且居中。
3. 天气数据出现后，时间卡片和天气卡片是否保持等高。
4. 其他卡片是否不再被同一行的高卡片强制拉长。

这些布局效果无法仅靠单元测试完全代替真实浏览器观察。除此之外，不需要重新测试之前版本的功能。
