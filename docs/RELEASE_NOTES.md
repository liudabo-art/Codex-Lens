# Codex Lens 0.4.0 · 型号对照与更新提醒 / Model comparisons and update notifications

- **桌面更新提醒。** 打包桌面端启动时在后台查看本仓库的公开 Release。发现新版会显示版本号和发布说明，可选「前往下载」或「稍后」。设置中可关闭启动检查，也可手动检查。下载与安装由用户确认。
- **更准确的官方对照。** 新增 GPT‑6.2 Astra／Sol 双协议、Claude 5.5 思考参数、Gemini 4 Neon 原生文本支持。旧官方型号退役或自动转路由后，在匹配、恢复和开跑前提示重新选择参考；仍可单测中转。
- **更好读、可复核的报告。** 桌面、历史与 HTML 显示双方成绩、可比较题数、请求条件及下一步。对照条件冲突时保留双方成绩并暂停差距判定。符合条件的型号可为 40 对新题复核单独确认双侧 32,768 输出 token 上限。
- **本机反馈摘要。** 报告和故障界面可预览并复制匿名摘要，用于在 GitHub 反馈题目、结论或运行问题。
- **研究与兼容。** 支持离线预览 GPT‑6.2 Sol 和 Claude Sonnet 5.5 的独立先导预算。保留四家 120／180 题试卷、旧成绩和匿名 v2 接口。所有结果仍为实验性，真实模型校准待授权实测。

Packaged apps can show the new version and release notes on startup. Choose **Open downloads** to visit the official Release in your browser, or **Later**. The app also offers a manual check and an automatic-check preference. Model retirement and rerouting checks, shared comparison reports and a separately confirmed review budget improve the evidence behind relay assessments. GPT/Codex, Claude, DeepSeek and Gemini remain supported for dedicated exams. Model findings are experimental.

## 安装包 / Packages

| 系统 / System | 文件名 / Asset |
| --- | --- |
| Windows 10/11 x64 | `Relay-Auditor-0.4.0-windows-x64-Setup.exe` · `Relay-Auditor-0.4.0-windows-x64-portable.zip` |
| macOS Intel x64 | `Relay-Auditor-0.4.0-macos-x64.dmg` |
| macOS Apple Silicon arm64 | `Relay-Auditor-0.4.0-macos-arm64.dmg` |
| Ubuntu 24.04 x64 | `Relay-Auditor-0.4.0-linux-x64.deb` · `Relay-Auditor-0.4.0-linux-x64.tar.gz` |
| Ubuntu 24.04 ARM64 | `Relay-Auditor-0.4.0-linux-arm64.deb` · `Relay-Auditor-0.4.0-linux-arm64.tar.gz` |

请从同一 Release 下载 `SHA256SUMS.txt` 校验所选安装包。升级前关闭旧程序。便携版须完整解压到新目录，保留随包资源和 worker。Windows 需系统已有 WebView2 Runtime，产物未签名。macOS 构建目标为 13+，使用临时签名，未做 Apple 公证。Linux 需 GTK 3、WebKitGTK 4.1 和 glibc 2.39+。

Verify the selected package against `SHA256SUMS.txt` from the same Release. Close the old app before upgrading. Extract portable packages into a new directory as a whole. Windows requires WebView2 and the packages are unsigned. macOS targets 13+ with ad hoc signing and no notarization. Linux requires GTK 3, WebKitGTK 4.1 and glibc 2.39+.

0.3.0 桌面端需要手动下载此版本。新版提示功能由 0.4.0 起提供。同一平台的桌面端沿用现有本地数据目录，保留原历史与成绩。各版本、安装包和公开状态以 [GitHub Releases](https://github.com/liudabo-art/Codex-Lens/releases) 为准。

## 文档与验证 / Documentation and verification

- [安装指南 / Installation](https://github.com/liudabo-art/Codex-Lens/blob/v0.4.0/docs/INSTALLATION.md) · [图文手册 / Manual](https://github.com/liudabo-art/Codex-Lens/blob/v0.4.0/docs/USER_MANUAL.md) · [四家支持范围 / Model support](https://github.com/liudabo-art/Codex-Lens/blob/v0.4.0/docs/FOUR_FAMILY_DETECTION.md)
- [验证记录 / Verification](https://github.com/liudabo-art/Codex-Lens/blob/main/docs/VERIFICATION.md) · [开发交接 / Developer handoff](https://github.com/liudabo-art/Codex-Lens/blob/main/docs/DEVELOPER_HANDOFF.md) · [工作进度 / Work log](https://github.com/liudabo-art/Codex-Lens/blob/main/WORKLOG.md)
- [版本源码 / Source](https://github.com/liudabo-art/Codex-Lens/tree/v0.4.0) · [v0.3.0 历史发布 / Previous release](https://github.com/liudabo-art/Codex-Lens/releases/tag/v0.3.0)
