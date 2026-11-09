# ALAXEE 品牌身份蓝图 — 阿拉曦，晨曦之光

> **Version**: 1.0  
> **Author**: Brand Creative Direction  
> **Date**: 2026-11-09  
> **Status**: Draft — Creative Exploration Phase  

---

## 1. 品牌核心精神

### 1.1 品牌定位

**英文名**：**ALAXEE**  
**中文名**：**阿拉曦**（"阿拉" = 音译，"曦" = 晨曦之光）  
**Slogan**：**Your Living Space, Lit by ALAXEE**（你的生活空间，由 ALAXEE 点亮）

**品牌精神**：  
- **曦光**（The Light）：晨曦之光，代表「开始」、「希望」、「生命力」  
- **动态**（Living）：活着的界面，有节奏、有响应、有故事  
- **透明**（Transparent）：半透明玻璃，清晰、现代、可信赖  
- **互动**（Interactive）：Pointer Spotlight、粒子拂动、光路径生成  

### 1.2 品牌人格

| 维度 | 描述 |
|---|---|
| **年龄**：25 岁，充满活力，有创造力，追求效率与美感的平衡 |
| **声音**：温和、清晰、现代，不张扬，但有力量 |
| **风格**：极简但不冷峻，温暖但不浮夸，动态但不喧宾夺主 |
| **价值观**：效率、美感、隐私、个性化 |

---

## 2. 品牌图形符号（Logo Mark）

### 2.1 核心符号：曦之 X（The Light of X）

**设计理念**：X 是「晨曦之光」的抽象表达。

| 元素 | 含义 | 形态 |
|---|---|---|
| **X 射线** | 光的「射线」 | 两条斜线，圆角 12px |
| **X 核心** | 光的「核心」（flare） | 圆形，drop-shadow |
| **X 轨道** | 光的「扩散」（粒子流） | 圆弧，stroke-dasharray 动画 |

**几何规范**：

- X 射线夹角：45°  
- X 射线长度：38px（compact） / 48px（large）  
- X 核心半径：1.7px  
- 所有曲线圆角：12px  

**颜色系统**：

| 状态 | 渐变色 |
|---|---|
| **默认** | `#FFD88A`（橙） → `#D99CFF`（紫） → `#69DDF2`（蓝） |
| **晨曦** | `#FFB74D`（暖橙） → `#FF9800`（橙） |
| **正午** | `#FFF176`（亮黄） → `#FFEB3B`（金） |
| **暮光** | `#9575CD`（柔紫） → `#7986CB`（蓝紫） |
| **星夜** | `#3949AB`（深蓝） → `#1A237E`（紫黑） |

### 2.2 静态 Logo Mark

**构成**：X 射线 + X 核心 + 粒子光环（3 圈）

- **内圈**：X 射线（主符号）  
- **中圈**：光粒子（8 粒子环，直径 50px）  
- **外圈**：大气粒子（16 粒子环，直径 64px）

**视觉规范**：

- 外框：`48x48`（compact） / `64x64`（large）  
- 透明背景  
- 无描边  
- 所有元素圆角 12px  

### 2.3 动态 Logo Mark

**动画系统**：

| 动画 | 触发 | 时长 | easing |
|---|---|---|---|
| **X 射线呼吸** | 自动 | 4s | ease-in-out |
| **X 核心闪烁** | 自动 | 4.8s | ease-in-out |
| **X 轨道旋转** | 自动 | 22s | linear |
| **粒子光环旋转** | 自动 | 15s | linear |
| **Pointer 涟漪** | Pointer Spotlight 拂动 | 0.8s | cubic-bezier(0.16, 1, 0.3, 1) |
| **欢迎光** | 首页加载 | 2s | ease-out |

**动画代码示例**（CSS）：

```css
/* X 射线呼吸 */
@keyframes alaxee-light-breathe {
  0%, 100% { stroke-width: 4.25; opacity: 1; }
  50% { stroke-width: 4.75; opacity: 0.9; }
}

/* X 核心闪烁 */
@keyframes alaxee-light-flare {
  0%, 100% { r: 1.7; opacity: 0.72; transform: scale(0.92); }
  50% { r: 1.7; opacity: 1; transform: scale(1.16); }
}

/* X 轨道旋转 */
@keyframes alaxee-light-orbit {
  to { stroke-dashoffset: -74; }
}
```

---

## 3. 品牌文字标志（Wordmark）

### 3.1 当前结构

`ALA`（半透明） + `XEE`（渐变） + `START`（小字）

### 3.2 优化方案

**新结构**：`ALA`（半透明） + `曦`（渐变大字） + `XEE`（渐变）

- `ALA`：`color-mix(in srgb, var(--text) 82%, transparent)`，560 字重  
- `曦`：**品牌核心**，大号渐变（橙 → 紫 → 蓝），drop-shadow  
- `XEE`：900 字重，渐变 + drop-shadow  
- `START`：8px 小字，`border-left: 1px solid var(--border)`  

**视觉规范**：

- 字体：Inter, system-ui, sans-serif  
- 字间距：`.14em`（ALA） / `.105em`（XEE） / `.24em`（START）  
- 对齐：baseline  
- 缩放：390px 以下缩小 10%，390px 以下再缩小 5%  

**动态效果**：

- **悬停**：`曦` drop-shadow 增强 20%  
- **Pointer 拂动**：`XEE` 轻微「光晕扩散」（box-shadow 动画）  

---

## 4. 品牌动态表现（Dynamic Brand Expressions）

### 4.1 首页加载（Welcome Light）

**场景**：用户进入 ALAXEE 首页

**动画**：

1. Logo Mark 出现，X 射线伸缩 3 次  
2. 粒子光环旋转 2 圈  
3. X 核心闪烁 2 次  
4. 光路径从 Logo 生成，延伸至时间模块  

**时长**：2s  
** easing**：ease-out  

### 4.2 Pointer Spotlight 经过（Light Ripple）

**场景**：Pointer Spotlight 拂动 Logo

**动画**：

1. Logo Mark 微振（scale 1.02 → 1.0 → 1.02）  
2. 粒子光环产生「涟漪」（半径扩大 5px → 缩小）  
3. 光路径从 Pointer 生成，延伸至模块  

**时长**：0.8s  
**easing**：cubic-bezier(0.16, 1, 0.3, 1)  

### 4.3 模块完成（Light Burst）

**场景**：用户完成待办、访问书签

**动画**：

1. X 核心闪烁 2 次  
2. 粒子光环「绽放」（半径扩大 10px → 消散）  
3. 光路径从模块生成，延伸至 Logo  

**时长**：0.8s  
**easing**：ease-out  

### 4.4 时间变化（Light Shift）

**场景**：晨曦/正午/暮光/星夜切换

**动画**：

1. Logo Mark 渐变色过渡（3s）  
2. X 射线颜色同步渐变  
3. 粒子光环颜色同步渐变  

**时长**：3s  
**easing**：ease-in-out  

---

## 5. 品牌应用规范（Brand Application Guidelines）

### 5.1 首页应用

| 位置 | Logo 大小 | 动画 | 交互 |
|---|---|---|---|
| **页脚** | compact | X 轨道旋转 + 粒子光环旋转 |悬停微振 |
| **加载页** | large | 欢迎光动画（2s） | 无 |
| **命令面板** | compact | X 射线呼吸 + 粒子光环旋转 | 悬停涟漪 |
| **Settings** | large | X 核心闪烁 | 悬停扩散 |

### 5.2 移动端应用（Future）

| 场景 | Logo 大小 | 动画 | 交互 |
|---|---|---|---|
| **App Icon** | 1024x1024 | 无（静态） | 无 |
| **启动页** | large | 欢迎光动画（1.5s） | 无 |
| **Tab Bar** | compact | X 射线呼吸 | 悬停扩散 |

### 5.3 PWA / Web App（Future）

| 场景 | Logo 大小 | 动画 | 交互 |
|---|---|---|---|
| **安装提示** | large | 粒子光环「包裹」Logo | 悬停涟漪 |
| **桌面快捷方式** | 256x256 | 无（静态） | 无 |

### 5.4 智能家居控制面板（Future）

| 场景 | Logo 大小 | 动画 | 交互 |
|---|---|---|---|
| **主控按钮** | large | X 核心闪烁（设备状态） | 点击触发 |
| **设备状态** | compact | 粒子光环颜色变化 | 悬停涟漪 |

---

## 6. 品牌声音与语气（Voice & Tone）

### 6.1 品牌声音

| 维度 | 描述 |
|---|---|
| **音高**：中低音，温和但有力量 |
| **语速**：中速，不快不慢 |
| **语气**：专业但不刻板，友好但不轻浮 |
| **词汇**：简洁、现代、温暖 |

### 6.2 语气示例

| 场景 | 旧语气 | 新语气 |
|---|---|---|
| **欢迎语** | "Welcome to ALAXEE" | "晨曦已至，ALAXEE 与你共启今日" |
| **加载中** | "Loading..." | "光已启动，正在照亮您的空间..." |
| **保存成功** | "Saved" | "光已记录，您的空间已更新" |
| **错误提示** | "Error" | "光路受阻，请稍后再试" |

---

## 7. 未解决问题（Open Questions）

| 问题 | 说明 | 优先级 |
|---|---|---|
| **动态 Logo 性能** | Canvas + SVG filter 的性能对比？ | High |
| **中文「曦」字设计** | 「曦」字是否需要定制字体？ | Medium |
| **PWA 安装提示动画** | 粒子光环「包裹」Logo 的实现方案？ | Low |
| **智能家居集成** | 如何将 X 标志作为「主控按钮」？ | Low |

---

## 8. 总结

**品牌核心**：  
- **曦光**（The Light）：晨曦之光，代表「开始」、「希望」、「生命力」  
- **动态**（Living）：活着的界面，有节奏、有响应、有故事  
- **透明**（Transparent）：半透明玻璃，清晰、现代、可信赖  
- **互动**（Interactive）：Pointer Spotlight、粒子拂动、光路径生成  

**品牌图形符号**：  
- **核心符号**：X（晨曦之光的抽象表达）  
- **静态 Logo Mark**：X 射线 + 粒子光环（3 圈）  
- **动态 Logo Mark**：X 射线呼吸、X 核心闪烁、X 轨道旋转、粒子光环旋转  
- **品牌文字标志**：`ALA` + `曦` + `XEE`（强化品牌名「阿拉曦」）  

**品牌动态表现**：  
- **首页加载**：欢迎光动画（2s）  
- **Pointer Spotlight 经过**：光路径生成 + 粒子涟漪  
- **模块完成**：X 核心闪烁 + 粒子绽放  
- **时间变化**：Logo Mark 色温渐变（3s）  

**未来生态应用**：  
- **移动端 App Icon**：X 标志 + 渐变背景  
- **PWA 安装提示**：粒子光环「包裹」ALAXEE Logo  
- **智能家居控制面板**：X 标志作为「主控按钮」  

---

**下一步**：  
- ✅ **品牌创意探索完成**  
- ⏭️ **等待用户确认方向后，开始撰写「可交互首页及品牌动态原型方案」**  
- 🚧 **技术实现路线待用户确认后，开始原型开发**
