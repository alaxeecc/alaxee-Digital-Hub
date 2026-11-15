# ALAXEE 品牌视觉设计重新研究报告与重新设计方案

> 版本：v1.2（细化版）
> 日期：2026-11-10
> 分支：`feat/alaxee-experience-prototype`
> 状态：重新研究结论锁定，进入 Logo 重设计（Phase 0–4）执行
> 依据：`docs/brand/brand-identity-blueprint.md`、`docs/product/experience-blueprint.md`、`docs/brand/logo-concepts/03-orbit-ring-flow.svg`、`src/components/AlaxeeLogo.vue`、`src/lib/theme.ts`

---

## 1. 任务理解与范围（AOS-1 §1）

**用户要解决的一件事**：让 ALAXEE 的品牌视觉与用户体验蓝图对齐到当前实现，并在此基准上启动 Logo 重设计。

**可观察的终点结果**：
1. 一份定稿的重新研究报告（本文件），记录所有决策与 5 条新约束。
2. 一组 4 时段 × 4 套独立形态/动态的 Logo 形态草案 + 对比页 + 流星开关对照。
3. `theme.ts` 接入 5 个新运行时变量（含 reduce-motion 安全阀）。
4. Logo 随时间相位切换形态、每形态独立动态，对齐体验蓝图 §2.2。
5. 通过 CI / TypeScript / Virtual QA 验证，含性能与 reduce-motion 检查。

**已存在的约束（引用源文件）**：
- `src/lib/theme.ts`：已定义 `TimePhase` 与 `--time-phase-*` 颜色变量，作为颜色基线复用。
- Liquid Motion 安全阀：**禁止新增运行时依赖、禁止常驻 requestAnimationFrame、reduce-motion 优先**。
- 安全边界：不修改 `alaxee.cc` 旧站；不碰生产数据/RLS/Cloudflare 生产设置，除非显式授权。

**不得改变**：现有品牌语义（曦 + X 的语义关联）；`AlaxeeLogo.vue` 的公开契约；`theme.ts` 中所有无关键；旧站代码。

**成功判据**：Logo 在任意时段均可读出"曦"的光寓意与可辨的 X 形态；4 时段各有独立形态与动态；所有动效在 reduce-motion 下降级为静态；构建与类型检查与 QA 通过。

**显式排除**：本报告不含旧站 `alaxee.cc` 改动；不含应用目录（Ecosystem Catalog）逻辑；不含生产部署与 DNS。

---

## 2. 关键证据（AOS-1 §4，已标注证据等级）

| 事实 | 来源 | 证据等级 |
|---|---|---|
| `theme.ts` 存在 `TimePhase` 类型与 `--time-phase-*` 变量 | `src/lib/theme.ts` | `SOURCE` |
| `AlaxeeLogo.vue` 已实现 4 时段基础形态与 CSS 切换 | `src/components/AlaxeeLogo.vue` | `SOURCE` |
| 10 份 Logo 探索产物在 `docs/brand/logo-concepts/`，含 `03-orbit-ring-flow.svg` | `docs/brand/logo-concepts/` | `SOURCE` |
| 体验蓝图 §2.2 定义 4 时段 × 模块专属动态 | `docs/product/experience-blueprint.md` | `SOURCE` |
| 品牌蓝图强调半透明、柔软、液态、互动 | `docs/brand/brand-identity-blueprint.md` | `SOURCE` |
| Liquid Motion 安全阀：无新增运行时依赖、无常驻 rAF、reduce-motion 优先 | `src/lib/theme.ts` | `SOURCE` |
| 用户确认 5 个主题变量与 4 时段动态对齐结论 | 用户已批准（会话记录） | `INFERENCE` |
| 用户新增"曦 + X 硬约束"与"各模块专属动态"要求 | 用户已批准（会话记录） | `SOURCE` |

---

## 3. 重新研究结论（对齐到实现）

### 3.1 Logo 硬约束（不可协商）
1. **曦关联必留**：必须能读出"曦"的光寓意（曦光/晨光/初日意象），不可仅靠抽象几何替代。
2. **X 关联必留**：必须保留可辨的 X 形态基因；允许柔化、弧化、环化、星尘化，但不可完全消失。
3. **几何硬核 X 必须替换**：原 `03-orbit-ring-flow.svg` 的硬锐角 X 语义错误、角度太锐、与轨道焦点冲突，需替换为"光/弧/环/星尘"形态。
4. **4 时段 × 4 套独立形态与独立动态**：每个时段一种 Logo 形态，配其专属动态，不可共用一套动效。
5. **流星为可选层**：保留为可开关的可选图层（默认关闭），或至少提供"开/关对照"，不作为常驻/全局效果。

### 3.2 UI 风格约束（用户细化版）
- **半透明**：模块与 Logo 采用半透明玻璃质感。
- **不限制材质**：允许光、弧、环、液态、星尘等多种材质表达。
- **柔软弹性**：动效使用缓动与弹性曲线，禁用生硬线性。
- **水滴液态**：核心过渡与焦点动效用液态水滴观感。
- **互动特效**：各模块拥有**符合模块特性的专属风格动态**，且可与用户操作互动（焦点、悬停、拖动等）。

### 3.3 4 时段形态 × 动态方向（形式不限，仅指向）
| 时段 | 形态方向（参考） | 独立动态（参考） |
|---|---|---|
| 晨曦 dawn | 曦光光带 / 曦弧 | 光带呼吸明灭 + 粒子缓流 |
| 正午 noon | 曦之核 / 光球 | 光爆扩散 + 核心强闪烁 |
| 暮光 dusk | 星球环绕 / 轨道环流 | 环流旋转 + 涟漪环外扩 |
| 星夜 night | 星辰 / 星尘 | 星尘随机闪烁 + 缓慢旋转 |

### 3.4 主题变量接入
- **复用**：`--time-phase-*` 作为颜色基线。
- **新增**：`ambient`（环境光）、`motion-rhythm`（动效节律）等 5 个运行时变量，写入 `src/lib/theme.ts`，并遵守 reduce-motion 安全阀。

---

## 4. 独立逆向评估（AOS-1 §3，自我反驳）

| 前提/假设 | 可能出错点 | 缓解 |
|---|---|---|
| "曦 + X 必留"与"形式不限"兼容 | 可能在形态库中找不到同时满足的解 | 优先保证曦光语义，X 以柔和/局部暗示，二者解耦打分 |
| 4 时段各自独立动效 | 动效叠加可能破坏 Liquid Motion 安全阀（常驻 rAF/性能） | 每形态动效用 `prefers-reduced-motion` 降级为静态；rAF 仅在活跃交互期，离开即停 |
| 各模块专属互动动态 | 模块多、特效多，易性能失控与焦点冲突 | 统一特效模板（缓动/液态/透明），集中预算；减少-motion 下统一降级 |
| 为可选层提供流星开/关对照 | 对照组可能变成变相常驻 | 开关状态独立存储，关闭时完全不渲染、不跑 rAF |
| 复用 `--time-phase-*` | 旧变量语义与新形态可能不完全贴合 | 仅取色值，语义层新增 `ambient`/`motion-rhythm`，不覆盖旧语义 |

**最关键的失败模式**：动效叠加超出安全阀 → 性能与无障碍事故。缓解：所有动效以 reduce-motion 为最高优先级降级点；rAF 仅在活跃期存活；新增特效需通过性能与无障碍检查（Phase 4）。

---

## 5. 执行计划（AOS-1 §6, §7，分阶段交付）

### Phase 0 — 定稿报告（本阶段）
- 输出本文件（ALAXEE 品牌视觉设计重新研究报告 v1.2）。
- 更新 `PROJECT_STATE.md` 检查点。

### Phase 1 — Logo 形态探索
- 在独立 `docs/brand/logo-exploration/` 目录（**不动** `src/assets/images/`）出 5–8 份不同形式草稿，均满足曦 + X 硬约束。
- 出 4 时段对比页 + 流星开/关对照。
- 交付物：SVG/草稿 + 一页对照说明。

### Phase 2 — 主题变量
- 将 5 个新变量接入 `src/lib/theme.ts`，复用 `--time-phase-*`，新增 `ambient`/`motion-rhythm`，遵守 reduce-motion。

### Phase 3 — Logo 动态对齐
- Logo 随时间相位切换形态；每形态独立动态，对齐体验蓝图 §2.2。
- 保留流星可选层（默认关）。

### Phase 4 — 验证
- CI / TypeScript 类型检查 / 生产构建。
- Virtual QA（UI/导航/交互/无障碍）含 reduce-motion 场景。
- 性能检查：无常驻 rAF、无新增运行时依赖。

---

## 6. 待验证事项（未证实）
- [ ] 各形态是否在 reduce-motion 下均正确降级为静态（需 Phase 4 RUN 验证）。
- [ ] 流星开关对照是否与既有用户偏好存储格式兼容（需源码确认存储键名）。
- [ ] `--time-phase-*` 各变量在当前 `AlaxeeLogo.vue` 的实际取值与新形态是否贴合（需源码核对）。
- [ ] 各模块专属动态的性能预算上限（需基准测试，未测）。

---

## 7. 下一步（单一动作）
执行 **Phase 1**：在 `docs/brand/logo-exploration/` 起草 5–8 份满足曦 + X 硬约束的 4 时段 Logo 形态草稿 + 对比页 + 流星开关对照。