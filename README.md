# Alaxee Start 1.0

Alaxee Start 是一个属于个人的浏览器起始页与数字工作台。它把快捷入口、待办、笔记、天气、个人设置和公共资源书签整合在同一个空间中。

## 1.0 版本：视觉系统与动态主题

- **四套视觉主题：** 极光漫游、曦光、棱镜花园、深海夜航。每套主题具有独立的色彩氛围、环境光、动态纹理和运动方式：极光漫游采用流动光带与星尘；曦光采用日轮光线与暖色呼吸；棱镜花园采用折射光片与斜向棱线；深海夜航采用网格与缓慢水波。
- **动态效果强度：** 完整动态、轻柔动态、静态三档，并尊重操作系统的“减少动态效果”设置。选择自定义壁纸后，主题纹理自动降低存在感，避免与图片争抢注意力。
- **自定义壁纸：** 支持本地选择 JPG、PNG、WebP 图片；浏览器会自动缩放并压缩为 WebP。可调背景遮罩和柔化程度。
- **壁纸私有存储：** 图片放入单独的私有 Supabase Storage 桶，只有所属账号可以读取。公开主页不会因此泄露私人壁纸。
- **设置兼容：** 视觉设置保存在现有 `user_settings.layout` JSONB 字段，不新增数据库表或列。
- **布局兼容：** 保存主页模块布局时保留主题、壁纸和工作台偏好，避免互相覆盖。
- **备份兼容：** 壁纸文件引用随现有设置一起备份；恢复时校验壁纸是否属于当前账号。更换壁纸不会删除历史文件，以免破坏旧备份。

## Supabase 数据库迁移

数据库结构、RLS 策略、Auth 触发器和 Storage 配置统一保存在 `supabase/migrations/`。迁移文件使用 Supabase 要求的 14 位时间戳前缀；已应用迁移不得改名、重排或在目标数据库中手动重复执行。完整版本记录与本地操作方式见 [`supabase/README.md`](./supabase/README.md)。

CI 会校验迁移文件命名、历史基线和事务边界。仓库中的迁移文件是版本化部署输入，不是需要在 SQL Editor 中逐条重复执行的一次性脚本。

## 技术架构

- Vue 3 + TypeScript + Vite
- Supabase Auth、PostgreSQL、Row Level Security、Storage
- Cloudflare Pages
- GitHub Actions 自动测试与构建
- Open-Meteo 天气数据

## 环境变量

本地从 `.env.example` 创建 `.env.local`：

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

浏览器构建中只允许使用项目 URL 和 Publishable Key。Supabase Secret Key、旧版 `service_role`、数据库密码和 Cloudflare Secret 不能放进 `VITE_` 环境变量，也不能提交到 Git。

## 本地开发

需要 Node.js 22.16+ 和 npm 10+：

```bash
npm ci
npm test
npm run build
npm run dev
```

## 发布流程

1. 将源代码和测试提交到 GitHub。
2. GitHub Actions 自动校验 Supabase 迁移、运行 `npm test`、TypeScript 检查和 Vite 生产构建。
3. CI 通过后，Cloudflare Pages 自动部署。
4. 根域名 `alaxee.cc` 的正式切换应在新版本验证完成后单独进行，不要在普通版本更新中修改 DNS。

## 数据与隐私原则

- 每个账号的数据由 RLS 隔离。
- 公共资源目录是应用共享资源；个人服务书签、设置和壁纸属于个人数据。
- 公开主页默认关闭；个人入口需要逐条公开。
- 备份文件可能包含私人网址、笔记和设置，应妥善保管。
