# 任务：网站加「意见反馈」入口（链接到腾讯问卷）

背景：站点负责人要留存家长的问题和建议，用腾讯问卷收集（问卷题目见 notes/问卷2-家长意见反馈.txt）。问卷链接还没拿到，先做好入口，链接为空时入口隐藏。

## 1. 配置
`app/config.js` 增加一项（保留现有 `baiduTongjiId` 不动）：
```js
// 家长意见反馈问卷链接（腾讯问卷等，需 https）。留空则不显示反馈入口。
feedbackUrl: ''
```
只接受 `https://` 开头的链接，否则视为空。

## 2. 入口位置（feedbackUrl 非空时显示）
1. **「须知」页**：在"关于访问统计"卡片之前加一张卡片「意见反馈」：
   - 一句说明："使用中遇到问题、有改进建议，欢迎告诉我们。问卷匿名填写，约 2 分钟。"
   - 一句红色小字提醒："孩子牵伸后明显疼痛、肿胀或尿色变深，请立即停止并就医或联系康复师，不要只填问卷。"
   - 一个大按钮「填写意见反馈」。
   - 须知目录（guide-jumps 那排胶囊）加一个「意见反馈」，路由 `#guide-feedback`。
2. **「本次反馈」完成页**（跟着做结束后选完感受的页面）：在底部按钮上方加一个次要文字链接「对这个页面有意见？填写反馈」。选了"疼，停下来了"时**不要**显示这个链接（那时应引导联系康复师，不是填问卷）。
3. **「记录」页**底部：一个次要文字链接「意见反馈」。

## 3. 链接行为
- 用真正的 `<a href="..." target="_blank" rel="noopener">`，不用 window.open。
- 点击时上报百度统计事件：类别 `feedback`，动作 `open`，标签为入口位置 `guide` / `finish` / `history`（沿用 stats 模块的固定白名单机制，把新事件加进白名单和 tools/check_stats.js）。
- 不往链接上附加任何参数（不带阶段、记录、日期等）。

## 4. 其他
- 单文件版与 Artifact 版构建脚本自动带上新的 config（应已如此，确认一下）。
- README「访问统计」节后加一节「意见反馈」：说明在 `app/config.js` 填 `feedbackUrl`，反馈数据在腾讯问卷后台查看和导出，结论记在 `notes/反馈与修改记录.md`。
- 样式沿用现有卡片和按钮；字号 ≥ 14px，按钮 ≥ 48px。

## 5. 自检
`node --check` 所有 js；`node tools/check_data.js`、`node tools/check_stats.js`、`node tools/build_single.js`、`node tools/check_single.js`、`node tools/build_artifact.js` 全部通过。在 check_stats.js（或新建 tools/check_feedback.js）里验证：feedbackUrl 为空或非 https 时三处入口都不出现；有值时三处出现、链接无附加参数、"疼"的完成页不出现。

不修改医学文字、剂量表、`app/media/`、`source/`、`baiduTongjiId`。

## 环境提示
本机 Windows 沙箱下 shell 命令会报 CreateProcessAsUserW 拒绝访问，这是已知问题，不要停下：用 node_repl MCP 工具通过 Node 的 fs 读写文件、用 vm/child_process 做检查；编辑也可用 apply_patch。不要执行 git。完成后用中文简要汇报。
