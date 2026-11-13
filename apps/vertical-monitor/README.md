# alaXee 竖屏信息屏 · V5

V5 的 720×1280 固定 SVG 是唯一视觉布局源。运行页面从 `screen-artwork.svg` 读取并内嵌原 SVG；脚本只更新 SVG 中预留的数据节点，不重新用 HTML/CSS 绘制布局。

## 运行方式（Windows）

1. 将图灵 5.2 屏切换为 Desktop Mode，并在 Windows 显示设置中选择“扩展这些显示器”。
2. 安装 Node.js 22.12 或更新版本；本程序无 npm 运行依赖。
3. 解压到固定目录，关闭旧预览后，双击 `Start-Preview.vbs`。
4. 首次打开时将 Edge 应用窗口拖到图灵屏，按 `F` 全屏。
5. 按 `S` 打开设置；按 `B` 选择本地图片或视频背景。背景保存在本机浏览器 IndexedDB，不上传。
6. 关闭程序时双击 `Stop-Preview.vbs`。

这是本机网页的 Edge 应用窗口，不是原生 EXE 或官方 TURZX 主题。浏览器窗口关闭后屏幕不再显示；停止脚本会关闭本机服务。尚未配置登录后自动启动。

## 数据状态

- 时间、星期、节日和节气：本机计算。
- Cloudflare/VPS 线路数据：用户手动连接本机 Network Monitor Agent（`127.0.0.1:17438`）后读取。
- 本机上传/下载：界面只接受 `traffic.uploadBytesPerSecond` 和 `traffic.downloadBytesPerSecond`。现有 Agent 只提供聚合 `bytesPerSecond`，所以会显示横线，不会错误地把聚合流量当成上下行。
- 天气、CPU/GPU 温度和占用率、RAM/VRAM：目前是示意数据，待后续接入真实来源。

## 开发验证

```powershell
npm test
node --check app.js
node --check server.mjs
```

## 安全边界

只监听 `127.0.0.1:5173`；背景与监控数据留在本机。不接管 TURZX USB/固件，不修改系统代理、TUN、DNS 或路由，不上传云端。
