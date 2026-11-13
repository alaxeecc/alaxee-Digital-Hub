# alaXee 竖屏信息屏 · V5

V5 的 720×1280 固定 SVG 是唯一视觉布局源。运行页面从 `screen-artwork.svg` 读取并内嵌原 SVG；脚本只更新 SVG 中预留的数据节点，不重新用 HTML/CSS 绘制布局。

## 运行方式（Windows）

1. 将图灵 5.2 屏切换为 Desktop Mode，并在 Windows 显示设置中选择“扩展这些显示器”。
2. 安装 Node.js 22.12 或更新版本；本程序没有额外 npm 运行依赖。
3. 解压到固定目录，关闭旧预览后，双击 `Start-Preview.vbs`。
4. 首次打开时将 Edge 应用窗口拖到图灵屏，按 `F` 全屏。
5. 按 `S` 打开设置；按 `B` 选择本地图片或视频背景。背景保存在本机浏览器 IndexedDB，不上传。
6. 关闭程序时双击 `Stop-Preview.vbs`。

这是本机网页的 Edge 应用窗口，不是原生 EXE 或官方 TURZX 主题。浏览器窗口关闭后屏幕不再显示；停止脚本会关闭本机服务。尚未配置登录后自动启动和自动定位到副屏。

## 数据来源与状态

- **时间、星期、节日和节气：** 本机计算。
- **Cloudflare/VPS 线路测速与网页响应：** 用户手动连接本机 Network Monitor Agent（`127.0.0.1:17438`）后读取。
- **本机上传/下载：** 读取 Network Monitor Agent 的 `traffic.uploadBytesPerSecond` 和 `traffic.downloadBytesPerSecond`。Agent 在监控会话期间每 5 秒汇总活动物理网卡的发送/接收字节增量。没有可用的方向性读数时显示横线，不会把总流量误作上下行。
- **CPU 占用和 RAM：** 从本机操作系统计数器计算/读取。
- **GPU 占用：** 优先读 LibreHardwareMonitor 传感器；未提供时回退 Windows GPU Engine 性能计数器。
- **CPU/GPU 温度与 VRAM：** 只读取本机已经运行的 LibreHardwareMonitor 或兼容的 OpenHardwareMonitor WMI 传感器。若传感器或驱动未提供某个值，显示横线；不会使用静态示意值填充。
- **VRAM 总容量：** 只有传感器提供明确总量才显示。部分 AMD 驱动/传感器组合可能无法提供该值，此时容量与百分比保持未知，不使用可能截断的旧字段估算显存总量。
- **天气：** 尚未接入天气服务，显示“未接入”，不显示示意温度。

系统指标只经由本机 `127.0.0.1:5173/api/system` 返回。传感器名称、设备标识和 WMI 标识不会发送到浏览器；所有数据留在本机。

## 硬件传感器说明

温度与部分 VRAM 数据需要本机已经运行、并提供 WMI 数据源的 LibreHardwareMonitor（兼容 OpenHardwareMonitor 命名空间）。本项目不会自动下载、安装、以管理员权限启动或修改该工具。若其 WMI 接口不可用，相关字段为空，CPU/GPU 负载和 RAM 仍按各自可用数据源显示。

## 开发验证

在仓库根目录运行：

```powershell
npm test
node --check apps/vertical-monitor/app.js
node --check apps/vertical-monitor/server.mjs
node --check apps/vertical-monitor/system-metrics.mjs
```

硬件指标纯函数测试位于 `tests/vertical-monitor-system-metrics.test.mjs`，由根目录 `npm test` 运行。

## 安全边界

只监听 `127.0.0.1:5173`；系统指标和背景留在本机，不上传云端。不接管 TURZX USB/固件，不修改系统代理、TUN、DNS、路由或 Mihomo 配置。
