# ALAXEE Start Theme / Material / Composition 契约草案

> 状态：实现前架构草案
> 目的：让主题在材质和视觉哲学上真正不同，同时不复制业务页面、不覆盖用户布局
> 依据：当前 v0.4 的 visual preferences、静态 WidgetHost、Home layout profiles、Workspace dashboard JSONB 与 shared visual material contract

## 1. 先拆开三个概念

主题、材质和构图不是同一个东西。

| 系统 | 负责内容 | 例子 | 是否应影响用户数据 |
|---|---|---|---|
| Theme Profile | 颜色、字体、色彩语义、图标语气、动效偏好 | BOARD、FOLIO、CLAY、STATION、POP | 只改变视觉偏好 |
| Material Recipe | 表面、边框、阴影、圆角、模糊、纹理 | paper / print-flat / clay / soft-inset / instrument / bold-block | 只改变组件表现 |
| Composition Profile | 首页与工作台的信息组织、列跨度、模块位置、内容密度 | collage / editorial / console | 是独立布局偏好，必须可预览、保存、取消 |

**关键规则：换主题不能自动换构图。**

用户可以喜欢 BOARD 的纸板材质，却保留当前首页模块排列；也可以在 FOLIO 主题下选择自己习惯的首页布局。主题推荐构图可以在 Layout Editor 中作为模板出现，但不能偷偷覆盖用户已经保存的布局。

## 2. 当前实现边界

已从 v0.4 开发分支读取：

- visual preference 保存于 user_settings.layout.visual。
- 现有 preset ID：aurora、solstice、prism、nocturne、observatory、atelier。
- 现有 Theme 应用通过 html[data-visual-preset]、html[data-theme] 和 html[data-motion]。
- Home 布局独立保存为 layout profiles，包含模块可见性、跨度、顺序和模板。
- Workspace overview 独立保存在 layout.workspaceDashboard。
- Workspace 书签、Todo、Notes 是独立业务界面，不应为了主题重构而复制业务逻辑。
- WidgetHost 与模块 registry 静态注册，不能引入远程任意 JS 或用户上传的 widget bundle。
- visual-materials.css 目前强制所有主题共享玻璃材质配方；这一点与新主题的纸面、平面、陶土、仪表盘概念不兼容。

## 3. Shared Material Contract 应如何升级

**不删除共享契约，而是从“所有主题同一玻璃材质”升级为“所有主题共享语义材质角色，每个主题选择受控的材质配方”。**

所有组件只使用有限的语义角色：

| 语义角色 | 负责对象 | 允许变化的视觉属性 |
|---|---|---|
| Primary Surface | 页面主要模块、Widget 主面板 | 背景、边界、圆角、阴影、模糊、纹理 |
| Secondary Surface | 卡片内的列表项、次级信息 | 背景层级、边界、阴影、圆角 |
| Interactive Surface | 按钮、导航、可点击入口 | 默认、hover、active、disabled 状态 |
| Inset Surface | 搜索框、输入框、凹槽 | 内凹/平面/边框、焦点轮廓 |
| Overlay Surface | Dialog、Popover、菜单 | 遮罩、层级、阴影和边界 |

每个 Material Recipe 只能定义这些角色，不允许每个 Vue 组件私自发明一套 blur、shadow、radius 和 border。

### 推荐配方

| Recipe ID | 典型主题 | 材质规则 |
|---|---|---|
| glass | Aurora、Signal Atlas 等现有方向 | 透明度、轻模糊、柔和边缘 |
| paper-board | BOARD | 不透明纸面、硬边线、硬偏移阴影、零 backdrop blur |
| print-flat | FOLIO | 低装饰表面、规则线、零阴影或极轻阴影 |
| clay | CLAY | 暖色表面、有限内凹/外凸、柔和短阴影 |
| soft-inset | SOFT | 连续表面、清晰控件轮廓、受控内凹 |
| instrument | STATION | 扁平面板、可见细边框、零模糊、无投影 |
| bold-block | POP | 不透明色块、粗描边、硬偏移阴影 |

### 必须遵守的规则

- 同一主题内部所有主面板必须遵循同一配方。
- 次级表面只比主表面低一个层级，不能每个组件随意叠加阴影。
- 交互控件边界和焦点轮廓必须清楚，不能为了“无边框”而让控件消失。
- 除 glass 外，其余配方默认不使用 backdrop-filter。
- 所有配方都必须提供 reduced-motion 和低性能退化表现。
- 不允许将动画、WebGL 或持续运行的纹理作为理解功能的必要条件。
- 材质更换不能改变点击区域、控件语义、焦点顺序和数据行为。

## 4. CSS 变量建议

共享样式应该只读取语义变量，不再把玻璃数值写死到每一个主题共有选择器中。

建议统一维护：

- Primary：surface / border / radius / shadow / filter / highlight
- Secondary：surface / border / radius / shadow / filter
- Interactive：surface / border / text / hover / pressed / disabled
- Inset：surface / border / focus / inset shadow
- Overlay：surface / border / shadow / backdrop
- Typography：display / body / mono / serif / scale / line-height
- Motion：duration-fast / duration-normal / easing / enabled

所有变量必须有 fallback。旧的 --surface、--border、--shadow、--accent 变量可以在兼容阶段继续映射，避免现有页面一次性大规模替换。

## 5. Composition 与用户布局必须分离

### 主题选择

只更新 user_settings.layout.visual 中的 preset、motion、壁纸等视觉偏好，不得自动修改：
- Home 布局 profiles 的顺序、可见性、跨度。
- Workspace dashboard 的 widgets 顺序、可见性、跨度。
- Workspace favorites、recent metadata。
- 任何书签、Todo、Notes 数据。

### 构图模板选择

如果以后增加 BOARD Collage、FOLIO Editorial、STATION Console 等构图模板：
- 作为 Layout Editor 内的明确模板操作。
- 先生成 draft，不立即写入数据库。
- 提供 Preview、Save、Cancel。
- 用户保存后只更新 Home layout 对应的 namespaced profile。
- Workspace overview 如果有自己的构图模板，必须独立选择和保存。
- 重新选择主题不能重置构图；重新选择构图不能改变主题颜色和材质。

### 兼容原则

- 现有用户 layout JSONB 里所有未知键都必须保留。
- 新字段只能在明确命名空间下增加，不得整体替换 layout。
- 旧 preset ID 与旧偏好始终有效，不能因为增加候选主题就强制迁移。
- 新主题未注册或资源加载失败时，必须安全回退到现有 Aurora。
- 只在用户明确执行“应用模板并保存”后，才能写入新的构图偏好。

## 6. 候选主题如何映射

| Theme | Material Recipe | 首轮 Home Composition 研究 |
|---|---|---|
| BOARD | paper-board | 不对称纸卡拼贴 |
| FOLIO | print-flat | 编辑出版分栏 |
| CLAY | clay | 中央托盘、同质表面 |
| SOFT | soft-inset | 连续表面网格 |
| STATION | instrument | 紧凑数据槽位 |
| POP | bold-block | 鲜明几何积木 |

主题可以提供推荐构图，但 Theme ID 与 Composition ID 永远不是同一个字段。

## 7. 实施步骤

1. 先把 visual-materials.css 从固定 glass 数值改为语义 surface 变量，并保持 Aurora、Signal Atlas、Editorial Canvas 的原始观感不变。
2. 新增 BOARD / FOLIO / STATION 的内部实验 token，不先把它们加入用户正式主题选择器。
3. 在 Visual QA 中用同一 fixture 生成候选 Home 截图；在 1440 / 1024 / 390 / 320px 比较。
4. 首轮仅验证材质、颜色和现有模块层级；不自动覆盖用户布局。
5. 第二轮再独立比较 Composition draft，不让主题选择偷偷改变模块排序或跨度。
6. 三页整体视觉一致性通过后，才评估是否将候选主题正式放进 Settings。

## 8. 验收门槛

- 现有六个 preset 的视觉回归截图不出现非预期变化。
- 主题切换不能改变 Home layout 和 Workspace dashboard 的保存数据。
- 任何新 recipe 都覆盖 primary / secondary / interactive / inset / overlay 五种角色。
- 文本、控件边界和焦点分别通过对比度检查。
- 320 / 390 / 768 / 1024 / 1440 / 1920 / 2560px 无非预期溢出或裁切。
- 所有重要操作支持鼠标、触屏和键盘。
- prefers-reduced-motion 下没有关键功能依赖动画。
- 新主题的加载性能和维护复杂度必须与视觉收益相称。

## 9. 当前明确不做的事

- 不复制 HomePage、WorkspacePage 或 SettingsPage。
- 不因为五个候选就增加五份业务组件。
- 不把拖拽、随机旋转、3D 翻页、CRT 闪烁、雷达扫描强行变成全局交互。
- 不在没有真实来源和数据链路时绘制虚假的在线状态、CPU 波形或节点延迟。
- 不在未经审查的情况下引入新动画库、WebGL 特效或第三方远程脚本。
- 不将用户当前保存的布局直接替换为设计提案中的默认布局。

---

**决策建议：先升级共享材质契约，再做 Home 视觉实验；Theme 与 Composition 独立保存、独立预览、独立验收。**
