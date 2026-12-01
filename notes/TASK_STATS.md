# 任务：接入百度统计（访问量、地区、访问 IP、功能使用次数）

目的：医生要统计网站的使用情况作为工作成绩：每天/每月访问次数、访客数、地区、访问 IP，以及家长实际用了哪些功能。站点托管在 GitHub Pages（https://wd850103.github.io/dmd-stretch/），也会以单文件版上传到 WorkBuddy。

## 1. 配置文件
- 新增 `app/config.js`：
  ```js
  window.DMD_CONFIG = {
    // 百度统计站点 ID：tongji.baidu.com 获取代码里 hm.js? 后面那串 32 位字符。留空则不统计。
    baiduTongjiId: ''
  };
  ```
- `app/index.html` 在 data.js 之前加载 config.js。`tools/build_single.js` 与 `tools/build_artifact.js` 都要把 config.js 内联进去。

## 2. 统计模块（app.js 内，或新文件 `app/stats.js`，同样要进两个构建脚本）
- 仅当 `baiduTongjiId` 非空、协议为 http/https、且 hostname 不是 `localhost`/`127.0.0.1`/`[::1]`/以 `.localhost` 结尾时启用；file:// 和本地预览一律不统计。
- 启用时按百度官方方式异步加载 `https://hm.baidu.com/hm.js?<ID>`，加载前 `_hmt.push(['_setAutoPageview', false])`，由我们手动上报页面。
- **页面浏览**：每次路由变化（含首次进入）调用 `_hmt.push(['_trackPageview', <虚拟路径>])`。虚拟路径基于当前页面目录 + 路由名，不含 hash 参数以外的任何信息，例如：`/dmd-stretch/app/today`、`/dmd-stretch/app/zone/knee`、`/dmd-stretch/app/follow/knee`、`/dmd-stretch/app/timer`、`/dmd-stretch/app/guide`、`/dmd-stretch/app/history`、`/dmd-stretch/app/stage`。（路径前缀用 `location.pathname` 去掉文件名得到，单文件版同理。）同一路由连续重复渲染不要重复上报。
- **事件**（`_hmt.push(['_trackEvent', 类别, 动作, 标签])`），只用固定的英文/拼音标识，不得包含日期、记录内容、自由文本或任何可识别个人的信息：
  | 类别 | 动作 | 标签 |
  |---|---|---|
  | stage | select | early / late / nonamb / unsure |
  | follow | start | `<zoneId>-<方法序号>` |
  | follow | finish | `<zoneId>-<方法序号>` |
  | feel | ok / mild / pain | `<zoneId>` |
  | video | play | `<视频 key>` |
  | session | start | 今日计划部位数 |
  | history | copy | （空） |
  | mark | done | `<zoneId>`（手动勾选今天已做） |
- 统计脚本加载失败或被拦截时，页面功能完全不受影响，不报错、不弹提示。所有 `_hmt` 调用都包在 try/catch 里。

## 3. CSP
- `app/index.html` 的 CSP：`script-src` 加 `https://hm.baidu.com`；`img-src` 加 `https://hm.baidu.com`；`connect-src` 改为 `https://hm.baidu.com`。
- 单文件版 CSP 做同样补充。
- Artifact 版宿主会拦截外部请求，统计在那里失效属正常，只需保证不报错。

## 4. 告知用户（个人信息保护要求，必须做）
- 「须知」页最下方新增一张卡片「关于访问统计」，文字：
  > 本站使用百度统计记录访问次数、访问时间、所在地区、设备类型和访问 IP 地址，仅用于了解本指导的使用情况。孩子的阶段、打卡和感受记录只保存在这台手机上，不会上传。
- 首次打开的「选择阶段」页底部，在现有小字下方加一行同样意思的短句：「本站使用百度统计记录访问次数、地区和 IP 地址，孩子的记录只保存在本机。详见须知。」
- `baiduTongjiId` 为空时这两处文字隐藏（避免声明了却没在统计）。
- README.md 的"功能"末尾一句"记录只保存在家长手机的浏览器里，不上传任何数据。"改为说明：孩子记录不上传；站点用百度统计记录访问量、地区与 IP。并在 README 增加一节"访问统计"：说明在 `app/config.js` 填写站点 ID，以及在 tongji.baidu.com 查看。

## 5. 自检
- `node --check` 所有 js；`node tools/check_data.js` 0 缺失；重新运行 `node tools/build_single.js`、`node tools/check_single.js`、`node tools/build_artifact.js`。
- 写一个 Node 测试（可放 `tools/check_stats.js`）：用假的 `window`/`location` 模拟，验证 (a) ID 为空或 localhost 时不加载脚本、不推送任何 `_hmt`；(b) 设置 ID 且 host 为 `wd850103.github.io` 时，路由切换会推送正确虚拟路径，且同一路由不重复；(c) 事件标签中不出现日期格式或中文自由文本。
- 不修改医学文字、剂量表、`app/media/`、`source/`。完成后用中文简要汇报。

## 环境提示
本机 Windows 沙箱下 shell 命令会报 CreateProcessAsUserW 拒绝访问，这是已知问题，不要停下：用 node_repl MCP 工具通过 Node 的 fs 读写文件、用 vm/child_process 做检查；编辑也可用 apply_patch。不要执行 git 命令，提交由 Claude 负责。
