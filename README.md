# DMD 家庭牵伸 · 手机版

给杜氏肌营养不良（DMD）患儿家长用的家庭牵伸指导，手机优先。内容与示范视频来自本院康复团队的《DMD 家庭牵伸指导》，医学文字逐字保留。

**在线使用：** https://wd850103.github.io/dmd-stretch/

## 功能
- **按病程阶段的今日计划**：早期独走 / 晚期独走 / 不能行走，自动列出重点部位和预计用时，超过 30 分钟提示分两次做。
- **7 个部位、16 种方法**：示范视频（可 0.5× 慢放、循环）、体位、步骤、剂量、注意事项。
- **跟着做**：自动计时、左右交替、语音 / 提示音 / 震动、屏幕常亮。
- **每次反馈与记录**：孩子"疼，停下来了"时显示警示信号、不计为完成；最近 14 天记录可一键复制给康复师。
- 记录只保存在家长手机的浏览器里，不上传任何数据。

> 本页为家庭康复训练参考，不能替代康复师的现场评估和指导。具体剂量以康复师给孩子定的方案为准。

## 目录
| 路径 | 说明 |
|---|---|
| `app/` | 网站本体（静态文件，无需构建）：`index.html`、`style.css`、`app.js`、`data.js`、`media/` |
| `index.html` | 仓库根目录跳转到 `app/` |
| `tools/check_data.js` | 逐字核对 `app/data.js` 与原版文字、视频对应关系 |
| `tools/build_single.js` | 生成单文件版 `dist/DMD家庭牵伸-单文件版.html`（视频内嵌，可上传到只接受单个 HTML 的平台） |
| `tools/build_artifact.js` | 生成 Claude Artifact 版 |
| `source/original_stripped.html` | 原版页面（已去除内嵌视频），用于核对 |
| `notes/` | 设计规格与验收记录 |

## 本地预览
```
python -m http.server 8000 --directory app
```
然后打开 http://localhost:8000 。修改 `app/data.js` 后请运行 `node tools/check_data.js`。
