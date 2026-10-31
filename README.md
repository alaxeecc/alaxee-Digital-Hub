# Alaxee Start v0.9.2

这是 v0.9.1 的小版本修复：

- 将头像权限辅助函数从 Supabase 受管的 `storage` schema 移到 `public` schema，避免创建函数时触发权限拒绝。
- 缩小首页时间卡片及天气卡片的最小高度。
- 为时间数字右侧增加字形留白，修复末位数字被卡片裁切的问题。
- 增加 SQL 结构和时间卡片样式回归测试。

## 更新顺序

1. 先按 `UPDATE-INSTRUCTIONS.md` 修复并运行 Supabase SQL。
2. 再替换列出的 GitHub 文件并提交。
3. 等待 GitHub Actions 完整构建通过。

本版本不增加 npm 依赖，不修改数据库表结构，不更改现有头像上传逻辑。
