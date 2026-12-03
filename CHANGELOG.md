# 变更记录 / Changelog

`VERSION` 定义桌面候选版本。题集版本与匿名接口版本分别管理。

## 0.4.0 型号对照与桌面更新提醒 / Model comparisons and desktop updates

[本版说明与安装包清单](docs/RELEASE_NOTES.md)。公开状态与实际下载以 [GitHub Releases](https://github.com/liudabo-art/Codex-Lens/releases) 为准。

- 打包桌面端启动时在后台检查公开 Release。新版弹窗显示版本和更新说明，用户可前往 GitHub 下载或稍后处理。设置提供启动检查开关和手动检查。/ Packaged apps show newer releases and release notes, with opt-out and manual checks.
- 更新 GPT‑6.2、Claude、Gemini Neon 的确切参数。旧官方型号退役或转路由时检查新匹配、恢复和任务开跑，提示重新选择参考。/ Exact model parameters and official-reference lifecycle checks.
- 桌面、历史、HTML 共享比较条件及结论，对服务方报告的版本差异、回退、拒答和截断分别处理。复核预算支持已核实同协议型号的双侧 32,768 token 上限。/ Shared comparison evidence and a separately confirmed extended review cap.
- OpenAI 与 Anthropic 优先先导方案更新。冻结研究校验已知型号生命周期边界，受控替换测量答案差异，保留试验失败证据。/ Updated keyless pilot proposal and lifecycle guard for frozen studies.

- 启动首批用户试用。首页直达安装包、合成报告与 10 题教程，新增故障及题目／报告 Issue 表单。 / Trial downloads, sample report, quick start and two feedback forms.
- 报告和故障界面可预览及复制本机生成的反馈摘要。 / Preview and copy local feedback summaries for reports and failures.

## 0.3.0 四家完整检测与研究证据 / Four-family exams and research evidence

[v0.3.0 历史说明与安装包](https://github.com/liudabo-art/Codex-Lens/releases/tag/v0.3.0)。软件检查不代表真实模型校准。

- 新增开发交接入口，记录阶段进度、源码基线、关键模块、复现命令、待办与验收门槛；工作与发布核验结果按日期持续记录，方便后续贡献者接手。
- M3 研究证据新增严格校验的匿名双侧考试成绩计数，正式验证期也可复算分数。分先导／验证报告完卷率、无法判断比例、成绩分布与样本标准差、证据缺失和实际用量；旧缺失不补零，不改变检测门槛。
- 保存固定失败类别、失败侧与题号，研究报告分组展示；任意异常正文不进入研究文件。取消、预算或未交卷仍保留进度，不产生最终成绩。
- 修复扩展研究可能冻结不受型号支持的推理变化配置的问题，校验包含温度的完整协议；已知等价的 DeepSeek minimal／low 不能冒充档位变化。不支持时前置拒绝，不自动改档。
- 四家专用开发范围确定为 OpenAI／Anthropic 并列 P0、DeepSeek／Gemini 为 P1；其他供应商保留现有兼容，暂停新增专用能力。旧 v0.2.0 标签与安装包保留。
- 新增独立 Claude `claude-exam-v1` 与 Gemini `gemini-exam-v1` 120／180 题完整考试、答案程序、边界和固定试卷回归。统一注册表贯穿预估、运行、校准、模拟、逐题重建；GPT/DeepSeek 旧 `exam-v2` 题目、答案及种子映射不变。
- 明确 Claude 切片追踪题中负向切片的结束边界，避免题目正文与答案程序不一致；冻结回归覆盖对应边界，答案、种子和其他家族试卷保持兼容。
- 推理参数按确切型号和协议核实，四家均使用相同的界面选项、官方匹配与请求前校验。Gemini 区分预算与具名档位；不猜测参数、不静默换型号或降档，旧不支持设置明确提示。
- 考试确认增加全部试卷规格指纹与双方设置绑定，排队前重新校验；失效预览或不支持的参数在请求／预算前拒绝。完善中转更好、同分和证据不足的直观反馈，桌面、历史与 HTML 继续共用结论。
- 四家原生考试接入独立冻结研究、离线预算与模拟，旧原生巡检研究限制和严格源码哈希保留。支持矩阵、双语说明、原理、手册和接口文档同步更新；软件验收仍不代表真实准确率校准。
- 新增纯离线 `calibration-plan`，展示研究各阶段、完整单次试验及重试的请求／token 预留、默认建议与用户额度缺口。建议需确认后应用；金额未知时明确保留未知，不自动降低试卷要求。
- 修复校准初始化忽略输出上限的问题；采集前拒绝显式冲突的协议、推理档位、输出上限或流式设置，保留冻结清单的条件。
- Claude／Gemini 基础校准研究仍保留显式 `assessment-v4`、两个基础场景、模型默认推理与温度的兼容限制；新完整考试按各自版本允许已核实参数。独立冻结和合成传输验收不代表已完成真实校准。
- 校准研究报告增加同题模板诊断，分别列出有效配对、未知、回退／改善、两侧格式失分与重试；分差仅描述先导样本，不自动筛题或改变判定门槛。
- 冻结考试先导记录按原试卷核对题号、种子、模板、难度及两侧身份，并核对请求、重试与配对总计。缺少逐题证据的兼容记录明确标记不可用，不补成零分。

## 0.2.0 实验性桌面预览 / Experimental desktop preview

[0.2.0 历史版本说明](https://github.com/liudabo-art/Codex-Lens/blob/v0.2.0/docs/RELEASE_NOTES.md)。发布日期以对应 GitHub Release 为准；下列合成验证不代表真实模型校准。

- 升级 `exam-v2`／`assessment-v4`，共用有界的唯一 JSON 恢复评分器，增加细分格式诊断与匿名逐题证据；报告不含题目正文或原始回答。考试每类能力和难度提供四种结构，并使用独立参考算法验证生成题答案。旧成绩保留原版本和原分数。
- 新增稳定历史 UUID、单条／批量／全库删除、当前卡片及复核联动。检测运行或排队期间提示等待，删除不重置用量或预算。
- 新增 13 章窗口内离线操作手册，12 张实际界面合成截图随安装包提供，Markdown 手册从同一内容源生成。
- 冻结校准工具和离线模拟支持新版考试、GPT/Codex 及 DeepSeek，分别记录完整请求计划、重试额度、先导模板统计和验证区间。校准结果仍需独立实采和复核。
- 修复考试题进入真实请求模块时被拒绝的问题，并兼容被错误标注为流式的完整 JSON 响应。真正中断的流仍保留未完成状态。
- 已有目标可调整每请求输出上限，考试预览展示双方输出上限。CLI 支持显式设置输出上限。
- GPT/Codex 与 DeepSeek 中转新增手动能力考试，支持 120 题标准卷、180 题加长卷和可选官方同题对照。考试开始前单独确认预算，整场交卷后显示总分和分项。
- 断连重试只补原题的失败侧，完整回复的格式失分独立列出。未交卷保留进度和用量。匿名 v2、桌面、历史详情和 HTML 使用同一份考试结论。

## 0.1.0 桌面预览 / Desktop preview

[0.1.0 平台、文件名和安装说明](https://github.com/liudabo-art/Codex-Lens/blob/v0.1.0/docs/RELEASE_NOTES.md)

- 独立桌面工作台、CLI、Python SDK 和本机回环页面。CC Switch/Codex++ 配置只读导入、模型列表和推理档位选择。
- 16 个官方站点预设，覆盖 10 家供应商。匹配同型号和设置时支持官方同题对照。未配置参考时支持单侧体检。
- 评估 v3 增加 GPT/Codex 分支代码与边界题、DeepSeek 多步约束题。可恢复的 JSON 格式偏差单列，缺失配对报告差距范围。
- 手动检测与复核在断流或连接失败后重试原题，仅重发失败侧，每题最多两次重试。中止时保留已完成成绩和实际用量。
- 桌面、历史和匿名 HTML 共用结论。四轮趋势要求同条件和不重叠的题目区间。检测默认关闭，周期与间隔可调。
- 用量分离官方登录、中转、官方 API 和未知来源。主监视器接入可使用匿名 v2 快照，独立仓库仍负责检测引擎与桌面交付。
- 提供 Windows、macOS 和 Linux 的原生候选构建工作流，以及离线模拟和冻结研究工具。真实模型校准仍待完成。
