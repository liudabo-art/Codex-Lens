# 30 天试用与反馈记录 / First 30 days of testing

2026-12-03 开始。目标是邀请 10 位已经在用中转的开发者，至少 5 位自行完成首测，收到至少 3 条可复现且能指导修改的反馈。先找用 CC Switch／Codex++ 管理 GPT/Codex 或 Claude 中转的人。试用者用自己的环境，在桌面里确认请求数和预算。

公开入口：[下载与示例](../README.md) · [10 题试用教程](FIRST_CHECK.md) · [提交反馈](https://github.com/liudabo-art/Codex-Lens/issues/new/choose)

12 月 3 日，首页和反馈表单已上线，试用邀请已发至项目仓库和 CC Switch 的 Show and tell。开始招募后，以试用者主动确认和可复现的问题统计参与情况。[项目试用帖](https://github.com/liudabo-art/Codex-Lens/issues/1) · [CC Switch 社区试用帖](https://github.com/farion1231/cc-switch/discussions/10263)

## 每周记录

| 截至日期（北京时间） | 最近 14 天独立访客 | 本周新增安装包下载 | 累计自愿确认完成首测 | 累计可复现反馈 |
| --- | ---: | ---: | ---: | ---: |
| 2026-12-03 基线 | 1 | — | 0 | 0 |
| 2026-12-10 | 待采集 | 待采集 | 待采集 | 待采集 |
| 2026-12-17 | 待采集 | 待采集 | 待采集 | 待采集 |
| 2026-12-24 | 待采集 | 待采集 | 待采集 | 待采集 |
| 2026-12-31 | 待采集 | 待采集 | 待采集 | 待采集 |

- 独立访客取 GitHub Insights → Traffic 的 14 天窗口，滚动窗口之间有重叠。基线为 1 位访客、2 次浏览。
- 下载数以 Releases 同一批安装／便携资产的公开计数为准。12 月 3 日 `v0.3.0` 八个包合计 9 次，校验文件和源代码归档不计入。每周用相邻两次快照差值。新版本首周单列资产基线后计入增量，统计中断时保留缺失。
- 一人只计一次自愿确认首测。仅有下载计数时，完成数保持已有确认值；无法核实时标记待核实。可复现反馈按问题去重，自发反馈和经邀请的反馈均可计入，维护者开设的招募帖不计入。
- 公开记录只保留汇总数和用户主动公开的 Issue 链接，私下邀请、联系方式和个人账号留在联系渠道。应用按现有隐私约定离线生成反馈摘要，由用户选择提交。

## 怎样把反馈变成改进

1. 询问试用者在哪一步卡住，或者请他们用自己的话解释结果、双方有几题能比较、下一步会做什么。能下载但跑不完就先修安装、导入和首次检测。能跑完但读不懂就修改报告，把同一示例交给下一位测试者。
2. 收到判分争议后按应用与题集版本定位源码，用家族、整轮种子和题量重建试卷，按题号、模板和题目种子核对。完整考试用 `relay_auditor.exam.exam_cases`，巡检用 `relay_auditor.assessment.assessment_cases` 和该家族的公开示例型号。记录是否复现，区分题面歧义、评分错误、协议故障和真实模型波动。确认代码缺陷后添加最小合成回归。改题或改评分按版本规则交付。
3. 每周按影响排序，以阻断首测、错误结论和反复出现的问题为先。更新 Issue 的处理结论、包含修复的版本与复测步骤。月底准备桌面更新，发布说明列出已验证的改动与来源 Issue。
4. 真实校准保持 OpenAI／Anthropic 并列优先。取得官方访问与单独预算授权后，先测同型号复考波动，再用冻结的新题跨日期验证弱替换检出率。DeepSeek／Gemini 维持现有支持。[实测方案](CALIBRATION_PILOT_PLAN.md)

The public log tracks four aggregate measures. GitHub downloads and voluntarily confirmed first runs are measured independently. Reproduce issues with synthetic fixtures and link verified fixes in the next desktop release.
