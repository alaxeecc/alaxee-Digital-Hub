# Alaxee Start v0.9.4 更新说明

本补丁修复 v0.9.3 的头像工具模块导出缺失，并针对主页时间卡片、天气卡片和网格拉伸做了布局修正。

## 本次修复

- 补齐头像工具模块导出：`avatarDataUrlToBlob`、`createAvatarStorageReference`、`getAvatarStoragePath`、`isAvatarStorageReference` 等函数。
- 同步 `.d.mts` 类型声明，确保 `App.vue` 与 `SettingsPage.vue` 可以正确导入。
- 时间数字改为真正居中，增加右侧字形安全空间，避免最后一位数字被裁切。
- 时间与天气模块在同一网格行保持等高，天气加载后不再单独拉长。
- 其他主页模块按自身内容自然定高，不再无意义填满网格行。
- 保留工作台入口、待办和笔记各自的内部滚动区域。
- 收紧桌面端首页纵向间距，尽量让常用内容更容易出现在首屏。

## 更新文件

需要替换：

- `src/lib/avatar-utils.mjs`
- `src/lib/avatar-utils.d.mts`
- `src/styles/main.css`

新增测试：

- `tests/avatar-utils-exports.test.mjs`
- `tests/home-layout-regression.test.mjs`

不需要执行 SQL，不需要修改数据库、环境变量或依赖文件。
