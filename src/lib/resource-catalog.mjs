/**
 * Alaxee Start 公共资源书签目录。
 * 这些项目只是应用内置的公开目录数据，不会自动写入任何用户的 Supabase 账户。
 * 用户只有点击“添加到我的入口”后，才会复制到自己的私人书签。
 */
export const RESOURCE_CATEGORIES = Object.freeze([
  'AI 与效率',
  '代码与项目',
  '云平台与部署',
  '数据库与数据',
  '前端开发文档',
  'API 与自动化',
])

export const PUBLIC_RESOURCES = Object.freeze([
  {
    id: 'chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com/', icon: '✦', category: 'AI 与效率',
    description: '打开 ChatGPT，在你的账号历史记录中继续对话。', keywords: 'openai ai assistant 对话 人工智能',
  },
  {
    id: 'github', title: 'GitHub', url: 'https://github.com/', icon: '🐙', category: '代码与项目',
    description: '代码托管、项目协作与版本管理。', keywords: 'git repository repo 代码 仓库',
  },
  {
    id: 'github-actions', title: 'GitHub Actions', url: 'https://github.com/features/actions', icon: '⚙️', category: '代码与项目',
    description: '自动化测试、持续集成与部署。', keywords: 'ci cd workflow 自动构建',
  },
  {
    id: 'cloudflare-dashboard', title: 'Cloudflare 控制台', url: 'https://dash.cloudflare.com/', icon: '☁️', category: '云平台与部署',
    description: '管理域名、DNS、Workers、Pages 和网络服务。', keywords: 'dns pages workers 域名 部署',
  },
  {
    id: 'cloudflare-pages-docs', title: 'Cloudflare Pages 文档', url: 'https://developers.cloudflare.com/pages/', icon: '📄', category: '云平台与部署',
    description: '静态网站托管、Git 集成和部署配置文档。', keywords: 'hosting deploy pages 文档',
  },
  {
    id: 'supabase-dashboard', title: 'Supabase 控制台', url: 'https://supabase.com/dashboard', icon: '🟢', category: '数据库与数据',
    description: '管理项目、数据库、用户认证和 Storage。', keywords: 'postgres auth storage database',
  },
  {
    id: 'supabase-docs', title: 'Supabase 文档', url: 'https://supabase.com/docs', icon: '📚', category: '数据库与数据',
    description: '数据库、RLS、Auth 和 Storage 官方文档。', keywords: 'postgres rls auth sql docs',
  },
  {
    id: 'vue-docs', title: 'Vue.js 文档', url: 'https://vuejs.org/guide/', icon: '💚', category: '前端开发文档',
    description: 'Vue 组件、响应式系统和组合式 API。', keywords: 'vue frontend framework',
  },
  {
    id: 'vite-docs', title: 'Vite 文档', url: 'https://vite.dev/guide/', icon: '⚡', category: '前端开发文档',
    description: '开发服务器、构建和插件配置。', keywords: 'vite build frontend',
  },
  {
    id: 'typescript-docs', title: 'TypeScript 文档', url: 'https://www.typescriptlang.org/docs/', icon: '🔷', category: '前端开发文档',
    description: '类型系统、编译器和语言参考。', keywords: 'ts types typecheck',
  },
  {
    id: 'mdn', title: 'MDN Web Docs', url: 'https://developer.mozilla.org/', icon: '🌐', category: '前端开发文档',
    description: 'HTML、CSS、JavaScript 和 Web API 参考。', keywords: 'html css javascript browser web',
  },
  {
    id: 'open-meteo', title: 'Open-Meteo', url: 'https://open-meteo.com/en/docs', icon: '🌦️', category: 'API 与自动化',
    description: '天气预报 API 与参数说明。', keywords: 'weather forecast api 天气',
  },
])

export function getResourceCategories(resources = PUBLIC_RESOURCES) {
  const present = new Set(resources.map((item) => item.category))
  return RESOURCE_CATEGORIES.filter((category) => present.has(category))
}

export function searchPublicResources(resources, query = '', category = '全部') {
  const term = typeof query === 'string' ? query.trim().toLocaleLowerCase() : ''
  return resources.filter((item) => {
    const categoryMatches = category === '全部' || item.category === category
    const text = `${item.title} ${item.url} ${item.category} ${item.description} ${item.keywords || ''}`.toLocaleLowerCase()
    return categoryMatches && (!term || text.includes(term))
  })
}
