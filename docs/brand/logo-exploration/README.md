# Logo Exploration · Phase 1

ALAXEE Start Logo 形态探索（Phase 1）。与设计文档 `ALAXEE品牌视觉设计重新研究：分析报告与重新设计方案.md` 对齐。

## 文件
| 文件 | 内容 |
|---|---|
| `1-dawn-lightband.svg` | 晨曦 dawn · 曦光交织带（光带呼吸 + 粒子缓流） |
| `2-noon-lightorb.svg` | 正午 noon · 曦之核光球（光爆扩散 + 核心强闪烁） |
| `3-dusk-orbital-flow.svg` | 暮光 dusk · 星球环绕环流（环流旋转 + 涟漪外扩） |
| `4-night-stardust.svg` | 星夜 night · 星辰/星尘（随机闪烁 + 缓慢旋转） |
| `5-meteor-onoff.svg` | 流星可选层 on/off 对照（默认关闭） |
| `comparison.html` | 4 时段对照页 + 流星开关对照 |

## 硬约束（不可协商，全部满足）
1. **曦关联必留**：每份均含初日/曦光语义（暖色光核、光晕、曦光粒子）。
2. **X 关联必留**：每份均有可辨的 X 形态（光带交叉 / 射线 / 轨道交叉 / 星尘排布）。
3. **几何硬核 X 已替换**：原 `03-orbit-ring-flow.svg` 的硬锐角 X 语义错误，已统一为光/弧/环/星尘形态。
4. **4 时段 × 4 套独立形态与动态**：每时段一种形态、一种专属动态，未共用一套。
5. **流星为可选层**：`5-meteor-onoff.svg` 显式 on/off，默认关闭，非常驻。

## Liquid Motion 安全阀
- 全部为 SVG 内联 `animate`，无新增运行时依赖、无常驻 `requestAnimationFrame`。
- 已在 `comparison.html` 加入 `@media (prefers-reduced-motion:reduce)` 降级（动效全部关闭）。

## 待验证（Phase 4）
- 各形态在 reduce-motion 下是否完全降级为静态（需 RUN 验证）。
- 各形态动态性能预算（无常驻 rAF 基准测试）。
- 与 `src/lib/theme.ts` 5 个新运行时变量接入后的实际取色/形态贴合度（需源码核对）。

## 状态
- 证据等级：`SOURCE`（本目录产物，未 RUN）。
- 与 `src/assets/images/` 隔离，未修改。
