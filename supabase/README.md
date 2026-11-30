# Supabase 数据库与存储配置

## 迁移历史基线

`migrations/` 是数据库结构的唯一版本化来源。文件名必须采用 Supabase CLI 约定的
`<14 位时间戳>_<描述>.sql` 格式；Supabase 只使用时间戳识别迁移版本。

当前四条基线与新加坡项目已应用的 `supabase_migrations.schema_migrations` 记录一一对应：

| 版本 | 文件 | 用途 |
| --- | --- | --- |
| `20261108082241` | `20261108082241_0001_initial_schema.sql` | 六张应用表、约束、索引、RLS、Auth bootstrap 触发器、公开主页 RPC |
| `20261108082306` | `20261108082306_0002_avatars_storage.sql` | 私有头像桶、头像引用约束、头像访问策略 |
| `20261108082312` | `20261108082312_0003_wallpapers_storage.sql` | 私有壁纸桶及所属账号访问策略 |
| `20261108082402` | `20261108082402_0004_restrict_internal_function_execution.sql` | 限制内部触发器辅助函数的执行权限 |

四条 SQL 主体来自目标项目已应用迁移记录的 `statements` 字段。原有短编号
`0002_*.sql` / `0003_*.sql` 已迁移为对应的 14 位版本文件名；旧短编号文件必须删除，
否则会被识别成两条新的、尚未应用的迁移。

**不要修改已发布迁移的时间戳或历史 SQL。** 数据库历史与 Git 文件必须保持相同版本。
新增变更应新建迁移，而不是编辑上述四条基线。

## 新迁移工作流

仓库 CI 会运行 `npm run supabase:migrations:check`，检查时间戳格式、重复版本、四条
基线文件是否存在，以及迁移文件是否包含内嵌事务控制语句。

本地开发按 Supabase CLI 工作流操作：

```bash
supabase migration new descriptive_name
# 编辑生成的 supabase/migrations/<timestamp>_descriptive_name.sql
# 在已初始化并审查过 supabase/config.toml 的本地项目中：
supabase start
supabase db reset
supabase migration list --local
```

连接远端后，CLI v3 的远端只读状态检查使用 `supabase migration list --remote`。
**不要在本任务或普通 CI 中执行 `supabase db push --remote`、`supabase migration repair`，
也不要在 Dashboard SQL Editor 中手工重放这些已应用迁移。** 任何远端数据库变更都必须
通过单独审查并取得明确授权。

Supabase GitHub Integration / Preview Branches 的连接和部署开关不由本迁移修复自动启用；
这项 PR 只恢复 Git 迁移基线和仓库校验。

## 壁纸与头像安全原则

- `avatars` 和 `wallpapers` 桶必须保持 Private。
- 头像读取策略只允许文件所有者读取，或在对应公开主页启用时读取该账号的头像。
- 壁纸始终只允许所属账号读取，不因公开主页启用而公开。
- Storage 对象路径第一层目录必须是当前账号 UUID。
- 壁纸允许的 MIME 类型仅为 `image/webp`，对象大小上限为 2 MB。
- 应用使用短期签名 URL 显示私有头像和壁纸；不得通过修改桶为 Public 绕过访问控制。
