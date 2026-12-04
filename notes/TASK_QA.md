# 任务：新增「问答」栏目（提问与建议入口 + 静态精选问答）

背景：站点负责人要让家长能提问、提建议，康复师挑选后统一回复，精选问答公开显示并长期保留。站点是静态的（GitHub Pages），所以：
- 提交 → 跳转到一个外部提问框链接（腾讯问卷，只有一两个输入框），链接配置在 `app/config.js` 的 `askUrl`。
- 精选问答 → 静态数据 `app/faq.js`（已由 Claude 写好，**不要改动其内容**），格式见文件头注释。

## 1. 配置
`app/config.js` 增加（保留 `baiduTongjiId` 不动）：
```js
// 家长提问 / 建议的提交链接（腾讯问卷等，需 https）。留空则提问按钮显示"提问入口即将开放"。
askUrl: ''
```
只接受 `https://` 开头的链接。

## 2. 底部第 5 个标签「问答」
- 底部标签栏改为 5 个：今天 / 动作 / 计时 / 问答 / 须知。图标用简单线条的对话气泡（内联 SVG）。375px 宽下 5 个标签文字不换行、点按区域 ≥ 48px。
- 路由：`#qa`（列表），`#qa-<id>`（直接展开并滚动到某条，便于分享）。返回栈规则与其他页面一致。
- `app/index.html` 加载 `faq.js`（在 data.js 之后）；单文件版、Artifact 版构建脚本同样内联 faq.js。

## 3. 「问答」页内容（自上而下）
1. 页面标题「问答」，一句说明："家长的提问由康复师挑选后统一回复，放在下面的精选问答里。"
2. **提问卡片**：
   - 大按钮「我要提问 / 提建议」：`askUrl` 有值时为 `<a href target="_blank" rel="noopener">`，不附加任何参数；为空时按钮置灰，文字"提问入口即将开放"。
   - 按钮下方红色提醒（始终显示）："这里不是实时回复。孩子牵伸后明显疼痛、肿胀，或尿色变成茶色、酱油色，请立即停止并就医，或直接联系孩子的康复师。"
   - 一行小字："请不要填写孩子的姓名、病历号等个人信息。"
3. **精选问答**：
   - 顶部分类胶囊：全部 + faq.js 中实际出现的分类（按固定顺序：安全、频率与时长、坚持与配合、动作要领、支具与器械、其他），可横向滑动。
   - 一个搜索框（按问题和回答文字过滤，不区分大小写；无结果时显示"没有找到相关问答，可以点上面的按钮提问"）。
   - 每条为可展开卡片：问题加粗；展开后显示回答段落（`{label,text}` 形式显示为"小标题：内容"）；底部来源行：
     - `source:'therapist'` → 绿色标签「康复师回复」+ `by` + `date`；
     - `source:'guide'` → 灰色标签「摘自本指导」+ `from`。
   - 康复师回复排在摘录之前（同类内按 date 倒序）。
   - faq.js 为空数组时显示"康复师精选的问答会陆续放在这里"。
4. 页面底部来源小字："精选问答为家庭康复训练参考，不能替代康复师的现场评估和指导。"

## 4. 其他入口
- 「本次反馈」完成页：选了"很轻松"或"有点酸"时，在底部按钮上方加文字链接「有疑问？去问答看看」→ `#qa`。选"疼，停下来了"时**不显示**。
- 「须知」页目录胶囊加「问答」→ `#qa`。

## 5. 统计（沿用 stats 模块白名单机制，更新 tools/check_stats.js）
- 页面浏览：`/…/app/qa`（展开具体条目不另报 pageview）。
- 事件：`qa` / `ask` / `qa-page`（点提问按钮）；`qa` / `expand` / `<faq id>`（展开某条）；`qa` / `search` / （空标签，不上传搜索词）。

## 6. 校验脚本 `tools/check_faq.js`
- 每条 id 唯一、cat 在允许列表、source 只能是 guide / therapist；therapist 必须有 by 与 date（YYYY-MM-DD）；guide 必须有 from。
- **source 为 guide 的每段回答（字符串或 label/text 的 text 与 label）必须在 `app/data.js` 去除 HTML 标签后的文本中逐字出现**；打印不匹配项并以非 0 退出。
- 回答和问题中不得出现疑似个人信息：11 位手机号、身份证号格式、"病历号"字样。

## 7. 自检
`node --check` 所有 js；`node tools/check_data.js`、`node tools/check_faq.js`、`node tools/check_stats.js`、`node tools/build_single.js`、`node tools/check_single.js`、`node tools/build_artifact.js` 全部通过。README 增加「问答」一节：如何设置 askUrl、如何在 faq.js 增加康复师回复、记录写在 notes/反馈与修改记录.md。

不修改医学文字、剂量表、`app/media/`、`source/`、`app/faq.js` 的内容、`baiduTongjiId`。

## 环境提示
本机 Windows 沙箱下 shell 命令会报 CreateProcessAsUserW 拒绝访问，这是已知问题，不要停下：用 node_repl MCP 工具通过 Node 的 fs 读写文件、用 vm/child_process 做检查；编辑也可用 apply_patch。不要执行 git。完成后用中文简要汇报。
