# 我给自己的 Codex 中转做了 10 道题，报告能看出什么？

准备一个已经在 CC Switch 或 Codex++ 中使用的 Codex／Claude 中转。先跑一次 10 题巡检，看看报告能不能帮你决定是否值得复测。下面的界面和分数均为合成示例。只想了解结果，可以直接打开示例报告。[下载桌面端](https://github.com/liudabo-art/Codex-Lens/releases) · [安装指南](INSTALLATION.md) · [示例报告](EXAMPLE_REPORT.md)

**官方 Gemini 对照提示（2026-12-03）。** 自 12 月 1 日起，`gemini-2.5-pro` 和 `gemini-2.5-flash` 的官方请求分别转到 `gemini-3.8-flash`、`gemini-3.5-flash-lite`。Google 计划于 12 月 15 日把 `gemini-4-argon` 转到 `gemini-4-carbon`。0.4.0 会在生效后提示旧官方参考不可用。若还在用 v0.3.0，请暂停用这些旧名称做官方同型号对照。仍可单测中转，或核对两侧型号后重新匹配。[Google 迁移公告](https://aistudio.google.com/docs/changelog#12-01-2026)

## 1. 导入供应商

打开桌面端，点左下角「添加或导入」。选 CC Switch 或 Codex++，点「一键读取供应商配置」。找到要测的中转，检查模型后点「导入目标」。如果没有找到配置文件，可以点「手动选择配置文件」。

![导入界面合成截图，显示配置来源、模型选择和导入目标](../relay_auditor/web/manual/import.png)

## 2. 看清请求量再开始

返回检测页，确认目标与模型。普通巡检预计向中转发 10 次请求。选用同型号官方参考时，预计向中转和官方各发 10 次。下图中的「预计 20 次请求」就是第二种情况。断连产生的重试也计入预算，界面会单独列出上限。看完预算后点「开始检测」。

如果只有中转 Key，可以直接跑单侧检测。有官方 API Key 且想比较时，点「补充官方参考」，等界面确认同型号匹配后再开始。

![请求量合成截图，显示预计 20 次请求及开始检测按钮](../assets/first-check-requests.png)

## 3. 读报告，决定是否再测

先看答对数和有效题数，再看哪些题无法评分。有官方对照时，查看两边可比较的同题数、分差和结论。图中两边完成全部 10 对题，中转答对 6 题，官方答对 9 题。报告显示差距，也说明本轮证据不足。愿意再验证一次，可以先看新题复核的请求量。

![报告合成截图，显示中转 6/10、官方 9/10 和建议复核](../assets/first-check-report.png)

**你看到这份报告后，知道下一步该做什么吗？哪句话最难理解？** 如果卡在安装、导入或检测，告诉我们你的系统、版本和卡住的步骤即可。提交前检查内容，分享合成示例或脱敏描述。[在 GitHub 提交反馈](https://github.com/liudabo-art/Codex-Lens/issues/new/choose)

完成首测后，欢迎在试用帖留言「已完成首测」，说说你的下一步判断。[试用招募帖](https://github.com/liudabo-art/Codex-Lens/issues/1)

0.4.0 可从报告或故障界面预览并复制摘要，再在浏览器打开对应表单。使用 v0.3.0 时可直接打开 GitHub 表单反馈。[试用进度](TRIAL_PROGRESS.md)

## 可转发的试用邀请

> 正在用 CC Switch 或 Codex++ 配置 Claude 或 Codex 中转？欢迎帮我试一次 Codex Lens 的 10 题巡检。导入一个你常用的中转，看看报告能否帮你判断接下来该做什么。如果过程中卡住，告诉我卡在哪一步。如果顺利跑完，请指出报告里最难理解的一句话。教程和报告截图都用了合成数据。[试用教程](https://github.com/liudabo-art/Codex-Lens/blob/main/docs/FIRST_CHECK.md) · [反馈入口](https://github.com/liudabo-art/Codex-Lens/issues/new/choose)
