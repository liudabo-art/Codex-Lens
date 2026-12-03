<img src="assets/codex-lens.png" alt="Codex Lens" width="72">

# Codex Lens · 中转模型检测器

**你的 Claude 或 Codex 中转，今天的表现怎么样？** 用一套可复现的题目看看它答对了什么、哪里掉分。有官方 API Key 时，还可以和同型号直接对照。

**[下载 Windows x64 安装器](https://github.com/liudabo-art/Codex-Lens/releases/download/v0.4.0/Relay-Auditor-0.4.0-windows-x64-Setup.exe)** · **[v0.4.0 全部平台](https://github.com/liudabo-art/Codex-Lens/releases/tag/v0.4.0)** · **[安装与升级](docs/INSTALLATION.md)** · **[先看一份示例报告](docs/EXAMPLE_REPORT.md)**

Try 10 reproducible questions on your Claude or Codex relay and see where it did well or lost points. An official API key lets you run the same questions on the matching official model. [English guide](README/README.md)

![合成演示：中转 6/10，官方 9/10，建议先预览请求量再决定是否复核](assets/first-check-report.png)

*合成界面示例。分数用于说明报告，模型检测结论目前为实验性。*

已有 CC Switch 或 Codex++ 中转配置？导入目标、确认请求量，就可以开始 10 题巡检。也欢迎告诉我们你在哪一步卡住，或哪句报告最难理解。[第一次检测图文教程](docs/FIRST_CHECK.md) · [加入首批试用](https://github.com/liudabo-art/Codex-Lens/issues/1) · [反馈问题](https://github.com/liudabo-art/Codex-Lens/issues/new/choose)

## 可以做什么

| 功能 | 使用方式 |
| --- | --- |
| 中转单侧体检 | 从 CC Switch 或 Codex++ 读取供应商配置，选择目标和模型。默认测 10 题，显示分项、无法评分原因和可比历史。 |
| 官方同题对照 | 选择供应商与地区并填写官方 API Key。匹配型号和设置后，默认两边各答 10 题。符合条件时可预览预算，再用 40 对新题复核。 |
| 完整能力考试 | GPT/Codex、Claude、DeepSeek、Gemini 可选 120 或 180 题，同型号官方对照使用同一批题。整场交卷后展示总分、分项与匿名逐题证据。 |
| 断连恢复 | 手动检测和复核在失败的一侧重试原题，最多两次。同题连续三次失败会结束本轮并保留已有成绩。每次额外请求计入预算。 |
| 历史与离线手册 | 历史支持单条、批量或全部删除，保留用量、预算和已登记参考。窗口内提供 13 章、12 图离线操作手册。 |
| 报告与用量 | 桌面、历史与匿名 HTML 共用结论，不保存原始回答。官方登录、中转供应商和未知来源分开，业务用量、探针与参考请求分别统计。 |
| 桌面更新提醒 | 打包桌面端启动时检查本仓库的公开 Release。弹窗展示版本和更新内容，可前往 GitHub 下载，也可在设置中关闭启动检查。 |

检测默认关闭，周期和间隔由用户控制。官方登录仅做用量统计。连接、基础评测、参考匹配和真实校准是四种独立的支持状态。

## 桌面下载

[所有版本与安装包](https://github.com/liudabo-art/Codex-Lens/releases) · [平台选择与安装](docs/INSTALLATION.md) · [版本说明](docs/RELEASE_NOTES.md)

## 快速开始

需要 Python 3.11 或更新版本。以下命令只运行合成示例和离线模拟。

```text
python -I -S -B run.py demo
python -I -S -B run.py calibration-simulate --trials 1000 --seed 42
```

Windows 源码桌面端可按[安装指南](docs/INSTALLATION.md)准备隔离环境，双击 `启动桌面端.cmd`。已构建的便携包应完整解压，再运行 `Relay-Auditor.exe`。原生构建矩阵覆盖 Windows、macOS 和 Ubuntu。 [构建与候选状态](docs/RELEASING.md)

## 文档与贡献

- [简体中文使用指南](README/README-Simplified_Chinese.md) · [English guide](README/README.md)
- [离线图文操作手册](docs/USER_MANUAL.md) · [考试规则与预算](docs/METHODS.md#capability-exam--能力考试)
- [技术与数学原理](Technical-Documentation-Principles-of-Mathematics-Transfer-Station-Inspection.md) · [方法与校准](docs/METHODS.md)
- [贡献指南](CONTRIBUTING.md) · [开发路线](docs/DEVELOPMENT_PLAN.md) · [文件指南](FILE_GUIDE.md) · [变更记录](CHANGELOG.md) · [验证记录](docs/VERIFICATION.md)
- [开发者交接与下一步](docs/DEVELOPER_HANDOFF.md) · [工作进度记录](WORKLOG.md)
- [首批试用进度](docs/TRIAL_PROGRESS.md)
- [CLI、Python 与接入契约](docs/EXTENDING.md) · [安全与隐私](SECURITY.md) · [MIT 许可证](LICENSE)

## 与 Token 监视器的关系

Codex Lens 源自 Token 监视器的检测模块，在此独立开发和验证。成熟后可在主项目另建集成分支，通过匿名 v2 快照读取检测和用量。两边分别管理版本与发布资产。 [上游 Token 监视器](https://github.com/3271741455CJ/Codex-Token-Usage-Monitor) · [接入契约](docs/EXTENDING.md#integration-contract--token监视器接入)
