# Supabase 安全检查清单

## 应用数据库

1. 在 Supabase Dashboard → Database → Tables 中确认六张应用表均启用 RLS。
2. 在 Database → Policies 中核对 `20261108082241_0001_initial_schema.sql`、
   `20261108082306_0002_avatars_storage.sql` 和头像迁移创建的策略；删除任何意外开放的宽泛策略。
3. 使用两个测试账号 A、B。A 创建私人入口、待办和笔记；B 不应读取 A 的记录，也不能伪造 A 的 `user_id` 写入数据。
4. 退出登录后，匿名用户不能直接读取个人资料、设置、待办或笔记。
5. 公开主页默认关闭；只允许通过受控 RPC 返回已启用主页中明确公开的入口。
6. 触发器辅助函数 `handle_new_user()`、`touch_updated_at()` 和 `rls_auto_enable()` 不应授予 `anon`、`authenticated` 或 `service_role` 直接执行权限；公开主页 RPC 与头像可见性辅助函数按迁移中的最小授权保留。

## Storage

7. `avatars` 桶保持 Private。头像只能由所属账号上传、更新和删除；匿名读取只能在对应公开主页启用时访问相应头像。
8. `wallpapers` 桶保持 Private，允许的 MIME 类型仅为 `image/webp`，对象大小上限为 2 MB。
9. 壁纸对象路径必须是 `<当前账号 UUID>/<文件 UUID>.webp`。读取、上传、更新和删除策略都必须将第一层目录限制为 `auth.uid()`。
10. 不允许 `anon` 角色读取壁纸；启用公开主页也不会改变壁纸访问权限。
11. 替换或移除头像、壁纸时保留旧版文件，避免之前导出的同账号备份引用失效。

## 迁移与项目配置

12. 所有迁移文件使用 14 位时间戳版本；不要重命名已经应用的迁移，也不要保留旧短编号副本。
13. 迁移文件不得包含顶层 `BEGIN` / `COMMIT` / `ROLLBACK`；Supabase Branching 为每个迁移提供事务边界。
14. 新增结构变更必须新建迁移，并通过 `npm run supabase:migrations:check` 与本地数据库重置验证；不得为了同步历史而直接修改远端迁移记录。
15. 保持自动暴露新表的设置关闭；只授予每张表所需的最小角色与操作。
16. Supabase Secret Key、`service_role`、数据库密码和 Cloudflare Secret 不能进入前端代码或 `VITE_` 环境变量。
17. GitHub Actions 校验迁移文件，并运行 `npm test` 与 `npm run build`；它不向任何 Supabase 远端项目执行 SQL。
