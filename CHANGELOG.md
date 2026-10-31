# 更新记录

## v1.0.1

- 修复 App.vue 未导入 applyVisualPreferences 导致的 TS2552。
- 将 SettingsPage.vue 的设置布局 JSON 状态改为 shallowRef，修复 TS2589 深层类型实例化错误。
- 新增视觉偏好集成回归测试。
