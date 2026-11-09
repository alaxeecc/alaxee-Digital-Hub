# ALAXEE 产品体验蓝图 — Living Personal Digital Space

> **Version**: 1.0  
> **Author**: Product Creative Direction  
> **Date**: 2026-11-09  
> **Status**: Draft — Creative Exploration Phase  

---

## 1. 核心愿景：Living Personal Digital Space（活着的个人数字空间）

ALAXEE 不再是「起始页」，而是一个「活着的界面」（Living Interface）——它感知用户行为、响应环境变化、有节奏地呼吸、有故事地呈现信息。它不是静态的仪表盘，而是你数字生活的「生态界面」。

### 1.1 品牌精神

| 维度 | 旧理解 | 新愿景 |
|---|---|---|
| **定位** | 个人起始页 / 快速入口 | 个人数字生态的「界面壳」（Interface Shell） |
| **时间观** | 静态时间显示 | 时间是环境变量，驱动全局氛围 |
| **信息观** | 静态卡片展示 | 信息是动态粒子流，可被用户「拂动」 |
| **互动观** | 悬停/点击反馈 | 多层交互：视觉反馈、粒子涟漪、光路径、悬浮控制 |
| **扩展观** | 仅 Web 首页 | 未来：手机/平板/桌面/智能家居的统一界面入口 |

### 1.2 设计原则

1. **活着**（Living）：模块有呼吸、环境有节奏、粒子有轨迹、时间有流动  
2. **透明**（Transparent）：半透明玻璃层次（大气层 → 主内容层 → 装饰层 → 操作层）  
3. **互动**（Interactive）：Pointer Spotlight 升级为「光路径生成器」  
4. **叙事**（Storytelling）：每个模块有专属动画语言，记录用户行为  
5. **可扩展**（Extensible）：模块系统预留 PWA/Web App 集成接口  

---

## 2. 产品体验架构（Experience Architecture）

### 2.1 动态生态四层架构

ALAXEE 的视觉系统是「四层动态生态」：

| 层级 | 描述 | 关键特性 | 技术实现建议 |
|---|---|---|---|
| **大气层**（Atmosphere） | 全局粒子背景、环境光流动 | 云层粒子、光流、晨昏变化 | 轻量级 canvas 或 SVG filter |
| **主内容层**（Core Content） | 五大模块（Hero/Weather/Search/Bookmarks/Workspace） | 统一玻璃材质、固定圆角 24px、blur 20px | `--alaxee-glass-*` 系统 |
| **浮动装饰层**（Floating Decor） | 悬浮光斑、轨迹粒子、环境光晕 | 可交互、Pointer Spotlight 引导 | CSS `position: fixed` + JS 路径生成 |
| **操作层**（Interaction） | Pointer Spotlight、命令面板、悬浮控制盘 | 光路径生成、悬浮菜单 | SVG path + `pointer-events: none` |

### 2.2 动态时间系统（Dynamic Time Flow）

时间不再是「HH:MM」的数字，而是**全局环境氛围**的驱动变量，每个时间段有**专属动态特效**，避免缓慢渐变的弱化感：

| 时间段 | 动态特效名称 | 核心视觉效果 | 模块互动方式 | 用户提示 |
|---|---|---|---|---|
| **晨曦**（5:00-9:00） | 晨曦粒子流 | 快速粒子流从左上→右下，暖橙光晕，呼吸节奏快 | Hero：粒子流增强；Search：光波扩散增强 | 「早安！今日天气晴朗」 |
| **正午**（9:00-12:00） | 光爆粒子 | 粒子爆发式扩散 + 强烈光斑闪烁，白光主调 | Search：光波扩散增强；Bookmarks：图标「发光」 | 「专注时间：建议隐藏非必要模块」 |
| **暮光**（18:00-22:00） | 蓝调涟漪 | 粒子形成「涟漪环」向外扩散，蓝紫色调，节奏中等 | Workspace：Todo 进度「能量环」变蓝 | 「工作结束：建议保存待办」 |
| **星夜**（22:00-5:00） | 星尘闪烁 | 粒子像星尘一样随机闪烁 + 缓慢旋转，深紫光晕，呼吸节奏慢 | Hero：星尘粒子云；所有模块「呼吸」减缓 | 「夜深了：建议降低屏幕亮度」 |

> ✅ **动态特性**：每个时间段有**专属动画曲线、粒子类型、节奏快慢**，避免缓慢渐变的弱化感  
> ✅ **兼容性**：用户可在「视觉设置」中禁用「动态时间氛围」，使用固定色温。

### 2.3 模块特色动画（Module Signature Motion）

每个模块有专属的「动画签名」，增强识别度与情感连接：

| 模块 | 动画特征 | 用户互动 | 技术实现 |
|---|---|---|---|
| **Hero** | 时间粒子流 + 姓名粒子云 + 微呼吸光晕 | Pointer Spotlight 拂动粒子云，生成光路径 | `canvas` + `requestAnimationFrame` |
| **Weather** | 云层粒子流（风速/降水驱动） + 气温光晕 | 悬浮显示「未来 5 天」动画预览 | CSS 动画 + SVG filter |
| **Search** | 输入时「光波扩散」 + 提示粒子 | 输入完成时「粒子绽放」 | CSS `keyframes` + `box-shadow` 动画 |
| **Bookmarks** | 访问时「轨迹粒子」+ 图标「呼吸」 | 长按悬浮显示「最近访问」粒子环 | `::before` + JS 路径生成 |
| **Workspace** | Todo：进度「能量环」；Notes：纸页翻动动画 | 拖拽 Todo 时「粒子拖拽」 | CSS `clip-path` + `transition` |

> ⚠️ **性能注意**：所有动画必须支持 `prefers-reduced-motion: reduce`，默认 `subtle` 模式。

---

## 3. 创新交互系统（Innovative Interaction）

### 3.1 Pointer Spotlight 升级版（光路径生成器）

**现状**：Pointer Spotlight 是简单的「跟随光斑」。

**升级**：Pointer Spotlight 升级为「光路径生成器」，支持：

| 功能 | 描述 | 交互方式 |
|---|---|---|
| **光路径** | 拖动 Pointer Spotlight 生成光轨迹 | 按住鼠标左键拖动，释放后轨迹「粒子消散」 |
| **粒子拂动** | Pointer Spotlight 拂动模块粒子，产生涟漪 | 移动光斑掠过模块，模块粒子产生「涟漪」动画 |
| **悬浮控制盘** | 长按模块，悬浮显示「控制盘」 | 长按模块 500ms，悬浮「不透明度/粒子强度/动画速度」控制盘 |

### 3.2 双击展开视图（Focus Mode）

**场景**：用户想专注于某个模块（例如写笔记、看天气）。

**操作**：**双击模块标题栏** → 进入「专注模式」。

**效果**：
- 除当前模块外，其他模块「淡出」（opacity: 0.3）
- 当前模块「放大」至全屏（玻璃半透明，背景可见）
- 模块内容区域「扩大」，提供更多操作空间
- 再次双击标题栏 → 退出专注模式

### 3.3 模块「共生」系统（Module Symbiosis）

模块间可「联动」，增强实用性与趣味性：

| 联动场景 | 触发条件 | 表现形式 |
|---|---|---|
| **天气 → Workspace** | 雨天或低温 | Workspace 自动提升「专注度提示」，Todo 进度环变蓝（冷静色） |
| **时间 → 模块** | 深夜（22:00 后） | 所有模块「呼吸」减缓，粒子流速降低 30% |
| **书签 → 书签** | 连续访问同一域名 3 次 | 书签模块自动生成「最近访问」粒子环 |

> ✅ **用户控制**：用户可在「模块设置」中关闭「模块共生」。

---

## 4. 未来生态扩展（Ecosystem Vision）

### 4.1 ALAXEE 作为「个人 OS 壳」

ALAXEE 的终极愿景是成为「个人操作系统壳」，统一所有设备与服务：

| 设备/服务 | 当前状态 | 未来扩展 |
|---|---|---|
| **桌面 Web** | 当前主战场 | 保留核心功能，强化「生态感」 |
| **平板/手机** | 未适配 | 移动端「轻生态」：只显示关键模块（Hero/Weather/Bookmarks），支持「手势」操作 |
| **智能家居** | 未集成 | 未来：ALAXEE 作为「智能家居控制面板」，显示灯光/温度/设备状态 |
| **PWA/Web App** | 未支持 | 未来：书签模块支持「PWA 兼容」，用户可将 Web App「钉」到模块上 |

### 4.2 模块可扩展性

**模块系统预留接口**：

| 接口 | 描述 |
|---|---|
| `module.on('focus')` | 模块进入焦点状态（双击/点击） |
| `module.on('particle')` | 模块生成粒子效果（用于悬浮/拖拽） |
| `module.on('sync')` | 模块与云端同步数据（用于 Workspace） |
| `module.on('extend')` | 模块扩展功能（例如 PWA 集成） |

> ✅ **现状**：当前模块系统已支持 `WidgetComponentProps`，未来扩展只需在此基础上添加事件监听。

---

## 5. 技术实现路线（Implementation Roadmap）

### 5.1 阶段一：静态创意 → 可交互原型（1-2 周）

| 目标 | 任务 | 交付物 |
|---|---|---|
| **动态时间氛围** | 用 CSS 变量驱动环境光（晨曦/正午/暮光/星夜） | `src/styles/environment-light.css` |
| **模块特色动画** | 用 CSS 动画实现模块「呼吸」、「光晕」、「轨迹」 | `src/components/widgets/*` |
| **Pointer Spotlight 升级** | SVG path 生成光路径，支持「拖动」 | `src/lib/pointer-surface.ts` |
| **悬浮控制盘** | 实现「长按模块 → 悬浮控制盘」 | `src/components/ControlPanel.vue` |

### 5.2 阶段二：轻量级粒子系统（2-3 周）

| 目标 | 任务 | 交付物 |
|---|---|---|
| **大气层粒子** | 轻量级 canvas（<10KB gzipped）实现云层/星尘粒子 | `src/lib/particle-system.ts` |
| **模块粒子** | SVG filter 或 CSS 动画实现「轨迹粒子」、「光晕」 | `src/components/widgets/*` |
| **Pointer 路径生成** | Pointer Spotlight 拖动时生成光路径，释放后「粒子消散」 | `src/lib/path-generator.ts` |

### 5.3 阶段三：模块共生系统（1-2 周）

| 目标 | 任务 | 交付物 |
|---|---|---|
| **天气联动** | 雨天 → Workspace 专注度提升 | `src/lib/symbiosis-engine.ts` |
| **时间联动** | 深夜 → 粒子流速降低 | `src/lib/symbiosis-engine.ts` |
| **书签联动** | 连续访问 → 生成「粒子环」 | `src/lib/symbiosis-engine.ts` |

### 5.4 阶段四：未来生态（长期）

| 目标 | 任务 | 交付物 |
|---|---|---|
| **移动端轻生态** | 移动端「手势」操作 + 精简模块 | `src/pages/MobilePage.vue` |
| **PWA 集成** | 书签模块支持 PWA 集成 | `src/modules/core/bookmarks/PwaWidget.vue` |
| **智能家居** | 集成 HomeKit / MQTT | `src/integrations/smart-home.ts` |

---

## 6. 设计系统（Design System）

### 6.1 视觉材质系统（Visual Material System）

| 层级 | 材质 | 半透明 | blur | border |
|---|---|---|---|---|
| **大气层** | 粒子背景 | 100% | 0px | 无 |
| **主内容层** | 玻璃 | 85% | 20px | `--border` |
| **浮动装饰层** | 光斑/光晕 | 90% | 8px | 无 |
| **操作层** | Pointer Spotlight | 100% | 0px | 无 |

### 6.2 动画系统（Animation System）

| 类型 | duration | easing | reduced-motion |
|---|---|---|---|
| **呼吸动画** | 4s | ease-in-out | 0 |
| **粒子流动** | 6s | linear | 0 |
| **光晕扩散** | 1.2s | cubic-bezier(0.16, 1, 0.3, 1) | 0 |
| **路径消散** | 1.5s | ease-out | 0 |

> ⚠️ **注意**：所有动画必须支持 `prefers-reduced-motion: reduce`，`reduced` 模式下 `duration: 0`。

---

## 7. 未解决问题（Open Questions）

| 问题 | 说明 | 优先级 |
|---|---|---|
| **粒子系统性能** | 轻量级 canvas 是否足够？还是需要 WebGL？ | High |
| **Pointer 路径生成算法** | 如何高效生成「自然」的光路径？ | Medium |
| **模块共生系统复杂度** | 是否会增加用户认知负担？ | Medium |
| **移动端手势操作** | 如何设计「轻生态」的手势系统？ | Low |

---

## 8. 总结

ALAXEE 的产品体验蓝图是「Living Personal Digital Space」——一个活着的、透明的、互动的、可叙事的、可扩展的数字生态界面。

**核心创新点**：

- **动态时间氛围**：时间驱动全局环境光
- **四层动态生态**：大气层 → 主内容层 → 浮动装饰层 → 操作层
- **Pointer Spotlight 升级**：光路径生成器 + 粒子拂动 + 悬浮控制盘
- **模块特色动画**：每个模块有专属动画签名
- **模块共生系统**：模块间可「联动」
- **未来生态扩展**：个人 OS 壳 → 移动端/智能家居/PWA 集成

**技术实现路线**：

- 阶段一：静态创意 → 可交互原型（CSS 动画 + Pointer Spotlight 升级）
- 阶段二：轻量级粒子系统（纯 Canvas API，<2KB gzipped）
- 阶段三：模块共生系统（天气/时间/书签联动）
- 阶段四：未来生态（移动端/智能家居/PWA）

---

**下一步**：  
- ✅ **创意探索完成**  
- ⏭️ **等待用户确认方向后，开始撰写 `brand-identity-blueprint.md`**  
- 🚧 **技术实现路线待用户确认后，开始原型开发**
