# ALAXEE Start 当前体验截图基线（2026-11）

> 类型：真实 Preview 的 Virtual QA 截图审阅记录
> Preview commit：a6055bc3fefc0a362e286ded6bf4729239dedf3c
> Virtual QA：Run #160，56 passed，0 failed
> Artifact：virtual-qa-160（68 个文件）
> Artifact URL：https://github.com/alaxee99/Alaxee-start/actions/runs/41300566866/artifacts/13080963757

## 1. 证据范围与限制

GitHub Actions 的 Chromium QA 日志确认：

- Cloudflare Pages Preview 的 build SHA 与预期 commit a6055bc3fefc0a362e286ded6bf4729239dedf3c 完全一致。
- Virtual QA 执行 56 项测试，56 passed。
- 本次截图与报告来自同一个 Preview commit。

但这批截图不是统一的视觉对比数据集：

- Home 1440px 截图显示空快捷入口和 0 个任务。
- Home 390px 截图显示 1 个快捷入口和 1 个未完成任务。
- Workspace 截图显示 12 个快捷入口的密度场景、1 个 Todo 和 1 条 Note。
- 主题图库截图使用另一组确定性候选内容。

因此，这批截图适合做现状结构审阅和问题发现，**不适合直接作为新主题之间的公平优劣对比**。下一轮需建立统一测试账号/数据 fixture，使 Home、Workspace、Settings 及各主题展示同一份内容。

## 2. 已审阅的代表截图

以下路径均相对于 virtual-qa-160.zip：

| 页面/用途 | 截图路径 | 视口 |
|---|---|---|
| Home | test-results/visual-qa-home-desktop-1440-1440×900--chromium-virtual-qa/home-desktop-1440.png | 1440 × 900 |
| Home | test-results/visual-qa-home-tablet-1024-1024×768--chromium-virtual-qa/home-tablet-1024.png | 1024 × 768 |
| Home | test-results/visual-qa-home-mobile-390-390×844--chromium-virtual-qa/home-mobile-390.png | 390 × 844 |
| Home | test-results/visual-qa-home-narrow-320-320×720--chromium-virtual-qa/home-narrow-320.png | 320 × 720 |
| Home density | test-results/visual-qa-bookmark-density-12-items-at-1440px-chromium-virtual-qa/home-bookmarks-12-1440.png | 1440px，12 条 fixture |
| Workspace | test-results/visual-qa-workspace-desktop-1440-1440×900--chromium-virtual-qa/workspace-desktop-1440.png | 1440 × 900 |
| Workspace density | test-results/visual-qa-bookmark-density-12-items-at-1440px-chromium-virtual-qa/workspace-bookmarks-12-1440.png | 1440px，12 条 fixture |
| Workspace | test-results/visual-qa-workspace-mobile-390-390×844--chromium-virtual-qa/workspace-mobile-390.png | 390 × 844 |
| Settings | test-results/visual-qa-settings-desktop-1440-1440×900--chromium-virtual-qa/settings-desktop-1440.png | 1440 × 900 |
| Settings | test-results/visual-qa-settings-mobile-390-390×844--chromium-virtual-qa/settings-mobile-390.png | 390 × 844 |
| Signal Atlas | test-results/visual-qa-visual-preset-an-e6950-es-deterministic-candidates-chromium-virtual-qa/preset-observatory-desktop-1440.png | 1440px |
| Editorial Canvas | test-results/visual-qa-visual-preset-an-e6950-es-deterministic-candidates-chromium-virtual-qa/preset-atelier-desktop-1440.png | 1440px |

## 3. 现有页面结构观察

### Home

当前主结构：

1. 顶部导航和账户区域。
2. Hero 与 Weather 并列的首屏信息行。
3. 居中的 Search。
4. Quick Access。
5. Workspace focus 摘要。

观察：
- 桌面构图清楚，阅读顺序为时间/天气 → 搜索 → 快捷入口 → 工作台摘要。
- 12 项快捷入口密度 fixture 中，首页显示精简入口组；完整管理仍在工作台。
- 当前快捷入口展示区仍有较强的卡片容器感，空状态时视觉面积与实际内容量不完全匹配。
- 主题装饰层与内容层目前仍以深色玻璃面板为主。

### Workspace

当前主结构：

1. 页面标题与空间概览。
2. 四张真实数据摘要卡片。
3. 全宽快捷入口管理面板。
4. Todo 与 Notes 两列。
5. 个人空间设置入口。

观察：
- 桌面将 Todo 与 Notes 并列，内容关系清楚。
- 快捷入口管理承载大量操作，12 项数据时 4 列卡片布局可读，但编辑操作图标较多，后续应评估紧凑表格视图是否更高效。
- 个人空间设置入口在桌面底部居中独立出现，视觉上与主工作区略有脱节；后续可评估是否调整到页面设置入口或侧栏，而非直接认定必须移动。
- 手机端将概览卡片折成两列，书签、Todo、Notes 和设置入口纵向堆叠，结构可用但页面较长。应优先评估内容优先级和次要信息折叠，而不是简单缩小组件。

### Settings

当前主结构：

- 桌面端为左侧 master-detail 导航与右侧设置内容面板。
- 手机端将设置分类列表放在内容表单前方，随后呈现当前分类表单和保存操作。
- 该结构在桌面和手机上都具有明确的信息层级；后续主题改变材质时，应保留导航位置、未保存内容与保存反馈语义。

## 4. 当前主题原型观察

### Aurora

- 目前仍是默认预设。
- 深色环境、蓝紫/青色氛围、玻璃层级和光晕仍是页面的主要视觉来源。

### Signal Atlas（observatory）

- 背景有工程网格、弧线、信号路径和仪器化标签。
- 主要内容仍使用现有玻璃面板配方。
- 与 Aurora 相比，背景与装饰身份更明确，但卡片表面材质变化有限。

### Editorial Canvas（atelier）

- 使用了编辑式标记、排版标签、线条、衬线时间和出版物式装饰。
- 主要内容仍保留共享玻璃卡片和相似的面板结构。
- 它已经有出版物气质，但距离 FOLIO 提案中的“无卡片、依靠栏线和排版组织信息”还有明显差距。

结论：Signal Atlas 和 Editorial Canvas 是有价值的构图原型，但还不能作为 BOARD、FOLIO、CLAY、STATION、POP 已经实现的证据，也不能视为五套成熟主题。

## 5. 已发现的问题与待验证假设

| ID | 发现 | 严重程度 | 证据 | 后续动作 |
|---|---|---|---|---|
| BASE-01 | 320px 下顶部导航标签被拆成逐字换行；“自定义主页”也被拆行 | 高 | Home 320px 截图 | 重新设计窄屏导航：图标/短标签/菜单等候选，保留可访问名称和足够触控面积 |
| BASE-02 | 当前跨页面截图的数据 fixture 不一致 | 高（影响设计评审公平性） | Home 1440 与 390、Workspace 截图的内容数量不同 | 建立固定 seed fixture，并在同一测试数据下生成主题及页面截图 |
| BASE-03 | 现有两个新原型仍共享玻璃卡片材质 | 中（影响主题差异目标） | Signal Atlas、Editorial Canvas 主题截图及 visual-materials.css | 在新材质契约中验证真正的纸面、平面、陶土、仪表盘等表面，不只增加背景装饰 |
| BASE-04 | Workspace 快捷入口编辑卡片包含多个小型图标操作，信息密度高时可能影响快速扫描 | 待验证 | 12 条快捷入口桌面截图 | 比较卡片模式与表格/索引模式的任务步骤、可读性和误触 |
| BASE-05 | Workspace 手机端页面较长 | 待验证 | 390px Workspace 全页截图 | 测量常见任务到达关键区域的滚动距离；评估次要信息折叠，不以缩字作为解决方案 |
| BASE-06 | Workspace 的个人空间设置入口在桌面主内容下方独立居中 | 低/待验证 | 1440px Workspace 截图 | 评估是否有更自然的导航位置，不以视觉整齐作为唯一依据 |

说明：BASE-04 至 BASE-06 是体验假设，不是已经确认的缺陷；需要任务测试和用户反馈支持后才能决定是否修改。

## 6. 下一轮统一基准 fixture

建议在 Virtual QA 中建立一份不含真实私人资料的固定测试数据：

- 12 个快捷入口，至少 4 个分类，覆盖长标题、长网址、无 favicon 和不同图标。
- 5 项 Todo：未完成、已完成、不同优先级、有截止时间、无截止时间。
- 5 条 Notes：短标题、长标题、空摘要、长正文、置顶项。
- 天气：成功、加载、空城市、错误四种独立状态。
- 用户状态：访客、已登录用户、公开主页访问者。
- 工作台状态：普通布局、密集布局、布局编辑 draft、保存成功、保存失败。

这份 fixture 应在每个主题、每个视口完全一致。测试数据必须是虚构数据，不得包含账号邮件、个人真实笔记或私人书签。

## 7. 下一轮截图与任务比较

每个候选构图至少生成：

- Home：1440px、1024px、390px、320px。
- Workspace：1440px、390px。
- Settings：1440px、390px。

同一提交、同一 fixture、同一主题模式下生成截图。首轮优先比较 BOARD、FOLIO、STATION，同时保留当前 Aurora、Signal Atlas、Editorial Canvas 作为基线。

任务比较：
- Home 搜索与打开快捷入口。
- Workspace 新建/编辑/完成 Todo。
- Workspace 新建/编辑 Note。
- 快捷入口编辑和顺序调整。
- Settings 切换主题、取消未保存更改并保存。

### 完成标准

- 每张截图都有 Preview SHA、视口、主题 ID 和 fixture 版本。
- 同一轮对比没有数据差异。
- 320px 无横向溢出，且没有不自然的逐字换行。
- 关键控件可见、可聚焦、可触屏操作。
- 任务步骤与完成时间可与当前基线对照。

## 8. 本次审阅结论

- Virtual QA #160 的自动化结果为 56/56 通过，证明当前测试覆盖的行为在该 Preview commit 上通过。
- 截图审阅仍发现 BASE-01 窄屏导航排版问题；因此不能把自动化通过等同于视觉验收通过。
- 当前截图作为结构参考保留；在建立统一 fixture 前，不用于候选主题的最终评分。
- 下一步先解决比较方法和真实页面基线，再进入新构图原型；此时不开始五套主题的批量 CSS 改造。

## 9. 最新统一基线复核（Virtual QA #166 / #168）

> 最新代码验证提交：2e29488eee68170d44fcf460eb330c5bf22ea158
> Preview：https://c180acb9.alaxee-start.pages.dev
> CI #268：success
> Virtual QA #168：57 passed / 0 failed
> QA run：https://github.com/alaxee99/Alaxee-start/actions/runs/41308092071
> QA artifact：virtual-qa-168（artifact id 13083764229）

### 统一 fixture 现已落地

Home / Workspace / Settings 视觉矩阵现在共用：

- 冻结时间：2026-11-01 12:00（Asia/Seoul）。
- 12 个快捷入口，含不同长度名称、多个分类和公开/私人状态。
- 5 项 Todo，含未完成、已完成、优先级和截止时间差异。
- 5 条 Notes，含置顶、短文本、长文本和空摘要。
- 固定 Seoul 天气响应。
- 固定视觉偏好、壁纸关闭和工作台概览布局。

浏览器测试只拦截 GET 请求；修改类请求仍按原路径处理，没有创建、更新或删除真实数据库记录。天气、Todo、Notes 等截图数据是测试 fixture，不是线上实时数据。

### 已复核的窄屏导航修复

- 320px：顶部导航标签不再逐字换行。
- 320px：Home 的“自定义主页”操作保持单行。
- 390px：导航完整可见，布局无横向溢出。
- 新断言测量文本实际行数，不再把正常字体 line-height 误判成换行。

### 已复核的 Workspace 移动端单一滚动流

旧行为：手机端将书签、Todo、Notes 分别限制在约 46vh / 40vh 的内部滚动区域，内容被截断在卡片内部，滚动提示不明显。

新行为：宽度不超过 760px 时，三个列表都取消 max-height 和内部 overflow；由整页承担纵向滚动。桌面端的内部滚动不变。

真实截图复核：
- 390px Workspace：12 个书签、5 个 Todo 和 5 条 Notes 全部进入页面流。
- 390px、20 个书签密度：20 项全部沿页面纵向排列，不再嵌套滚动。
- 1440px、20 个书签密度：列表仍限制在管理区域内滚动，桌面布局保持紧凑。

需要继续观察的取舍：移动端内容变得更长，这是可见性和单一滚动体验的明确交换。后续可以再研究搜索、分类筛选、折叠分组或“显示更多”，但不能无提示地隐藏书签或笔记。

### 最新截图结论

- Home 320 / 390：导航问题已解决；整体仍是现有深色玻璃系统。
- Home 1024 / 1440：Hero + Weather、Search、Quick Access、Workspace focus 的阅读顺序明确，但卡片式布局与共享玻璃材质仍然非常突出。
- Workspace 390：手机端管理列表变长，但每一项可通过页面滚动自然访问。
- Workspace 1440：12 项书签、Todo、Notes 信息层级清楚；管理卡片内操作较多，后续主题原型可以比较列表/表格/索引式组织。
- Settings 390 / 1440：分类导航和表单结构清楚，现有主表面仍共享玻璃材质。

### 当前基线决策

1. BASE-01（320px 导航逐字换行）已修复并通过 QA。
2. 新增 BASE-07（Workspace 手机端多重内部滚动）已修复并通过 QA；后续观察页面过长问题。
3. BASE-02（不同页面截图数据不一致）已通过统一 fixture 解决。
4. 当前视觉主题仍以共享玻璃材质为主；BOARD / FOLIO / STATION 还没有在应用中实现。
5. 下一步进入 Home 主题候选原型之前，先完成 Theme / Material / Composition 的契约设计和调色板评审；不要直接批量加主题 CSS。

