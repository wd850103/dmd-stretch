# 任务：单文件版（给 WorkBuddy 等只接受一个 HTML 的平台）

背景：原版 DMD 页面托管在 WorkBuddy（单个约 26MB 的 HTML，视频以 base64 内嵌）。康复老师要用同样方式发布我们的新手机版，所以需要一个**完全自包含的单个 HTML 文件**。多文件版 `app/` 与 Artifact 版 `dist/artifact.html` 保持不变且必须继续正常工作。

## 要求
1. 新增无依赖构建脚本 `tools/build_single.js`，输出 `dist/DMD家庭牵伸-单文件版.html`：
   - 完整 HTML 文档（含 `<!doctype html>`、`<html lang="zh-CN">`、`<head>`、`<body>`），viewport 含 `viewport-fit=cover`。
   - style.css、data.js、app.js 全部内联。
   - **去掉或改写 CSP meta**：单文件需要内联脚本/样式、`data:` 图片、`blob:` 视频。要么删除 CSP meta，要么改为允许 `'unsafe-inline'`、`img-src data:`、`media-src blob:`（推荐保留一个收紧后的 CSP：`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src blob:; base-uri 'none'; form-action 'none'`）。
   - 11 张封面 webp → `data:image/webp;base64,...`，直接作 poster。
   - 11 个 mp4 → **不要**放进 `src` 属性或 JS 字符串字面量。每个视频放进一个惰性数据块：`<script type="application/octet-stream" id="vid-<key>">BASE64</script>`（浏览器不会执行、JS 引擎不会解析），放在 body 末尾、应用脚本之后。
2. app.js 增加一个很小的媒体解析层（多文件版行为不变）：
   - `mediaPoster(key)`、`mediaVideo(key)`：默认返回 `media/<key>.webp|mp4`；若页面存在 `#vid-<key>` 数据块，则 poster 用内联 data URI，视频在**首次播放时**才 `atob` → `Uint8Array` → `Blob('video/mp4')` → `URL.createObjectURL`，并缓存 URL。
   - 内嵌模式下渲染 `<video>` 时**不设置 src、不显示原生 controls**（否则用户点原生播放键没反应）；点"播放示范"按钮时，在同一个点击处理函数里同步设置 `src`、加上 `controls`、`load()`、`play()`（iOS 需要在用户手势内同步完成），隐藏覆盖按钮。0.5× 慢放、循环按钮在内嵌模式下也要可用（未加载时先加载再应用）。
   - 解码失败时给出现有的 message 提示，不要让页面崩溃。
3. 页面加载阶段不得触碰视频数据块（不要在启动时读取 textContent），保证 iOS Safari / 微信打开 25MB 页面不卡死。
4. 构建后自检：
   - `node --check` app.js；对单文件里内联的应用脚本也做语法检查；
   - `node tools/check_data.js` 仍 0 缺失；
   - 校验 11 个视频数据块解码后的字节与 `app/media/*.mp4` 的 SHA-256 一致，11 个 poster 同理；
   - 打印单文件大小；
   - 重新运行 `node tools/build_artifact.js`，确认 Artifact 版仍可生成。
5. 不修改医学文字、剂量表、`app/media/`、`source/`。完成后用中文简要汇报。

## 环境提示
本机 Windows 沙箱下 shell 命令会报 CreateProcessAsUserW 拒绝访问，这是已知问题，不要停下：用 node_repl MCP 工具通过 Node 的 fs 读写文件、用 vm/child_process 做检查；编辑也可用 apply_patch。
