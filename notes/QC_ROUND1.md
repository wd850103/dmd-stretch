# 第一轮验收意见（Claude → Codex）

总体：通过。数据核对 0 缺失；今天/动作/详情/跟着做/反馈/记录/计时/须知在 375×812 手机视口和深色模式下均正常；"疼，停下来了"分支正确。16 个方法的更正正确，感谢。

需要修改（按优先级）：

1. **去掉全部 `window.confirm`**（app.js 约 538、595、621 行三处）。要发布到 Claude Artifact 页面，那里 `confirm()` 直接返回 false，会导致"结束"按钮永远无效、清空记录无法执行；微信里系统弹窗也会显示域名，观感差。改为页面内的底部确认面板（bottom sheet）：标题一句、两个大按钮（主按钮"确定结束"/"继续计时"等），遮罩点击 = 取消，Esc = 取消，焦点进入面板。离开计时页（返回键/切标签）也用同一面板。
2. **路由改成不含 `/`、`?` 的纯 hash**：Artifact 宿主只同步形如 `#name` 的 hash（仅 ASCII 字母、数字、连字符）。改为：`#today`、`#zones`、`#zone-achilles-1`（部位-方法序号）、`#follow-achilles-1`、`#follow-timer`、`#timer`、`#guide`、`#guide-signals`、`#guide-principles`、`#guide-stages`、`#guide-prefs`（不要用 `settings`，被宿主保留）、`#history`、`#stage`。空 hash 视为 `#today`。返回栈逻辑保持现有效果。
3. **最小字号 14px**：今天页进度环里的"已完成""重点部位"（12px）、周打卡的"周一…周日"（13px）等所有 <14px 的文字提到 ≥14px，必要时调整布局。
4. **记录页**：没有任何记录的日期合并成紧凑的一行灰字（例如"11-25 ~ 11-30 无记录"或每个空日期一行小高度），不要每个空日期占一张大卡片。
5. **跟着做的"动作提示"**：按 SPEC，在该方法 note 与该部位 bads[0] 之间每 8 秒轮换一次（有淡入淡出，尊重 reduced-motion）。
6. **新增构建脚本 `tools/build_artifact.js`**（node，无依赖）：读取 app/index.html、style.css、data.js、app.js，输出 `dist/artifact.html`：
   - 不含 `<!doctype>`、`<html>`、`<head>`、`<body>` 标签（宿主会包一层骨架），直接以 `<title>DMD 家庭牵伸</title>`、`<meta name="claude:viewport-fit-sides" content="cover">`、`<style>…</style>` 开头，然后是 body 内的 DOM，最后 `<script>`(data.js) 和 `<script>`(app.js) 内联；
   - 去掉页面自带的 CSP meta（宿主有自己的 CSP）；
   - 媒体仍用相对路径 `media/<key>.mp4|webp`（发布时作为同级文件上传）；
   - 所有 `localStorage` 读写必须包 try/catch，读不到时页面照常可用（请检查 app.js 是否已满足，不满足则修）；
   - `navigator.clipboard.writeText` 失败要退回到选中文本框（已有的话确认一下）。
   - 侧边留白满足 `padding-left: max(16px, env(safe-area-inset-left, 0px))` / right 同理（若当前已有等效写法可保留）。
   独立版 `app/index.html` 保持多文件形式不变。
7. 改完重新运行 `node tools/check_data.js`、`node --check` 所有 js、`node tools/build_artifact.js`，并对 `dist/artifact.html` 内联后的脚本也做一次语法检查。

不要改动医学文字、剂量表、`app/media/`、`source/`。完成后用中文简要汇报改动清单。
