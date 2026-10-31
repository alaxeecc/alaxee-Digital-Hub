# Alaxee Start v1.0.1 修复说明

本次只修复 v1.0.0 的两处 TypeScript 集成问题。

## 需要更新的文件

1. 用本压缩包中的 `src/App.vue` 完整替换仓库同路径文件。
2. 用本压缩包中的 `src/pages/SettingsPage.vue` 完整替换仓库同路径文件。
3. 将本压缩包中的 `tests/visual-preferences-integration.test.mjs` 添加到仓库同路径。

不要替换 `src/lib/theme.ts`，该文件已经导出 `applyVisualPreferences`，问题只是 App.vue 漏掉导入。

## 修复内容

- App.vue 从 `src/lib/theme.ts` 导入 `applyVisualPreferences`。
- SettingsPage.vue 将 `ref<Json>({})` 改为 `shallowRef<unknown>({})`，避免 Vue 对 Supabase 递归 JSON 类型进行深层响应式展开，从而规避 TS2589。
- 新增自动回归测试，检查导出/导入关系和 shallowRef 声明。

不需要执行 SQL，不需要修改数据库、环境变量、package.json 或 package-lock.json。
