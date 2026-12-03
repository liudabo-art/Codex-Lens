(function () {
  'use strict';
  const identityNames = {
    baseline_missing: '缺少匹配基线', baseline_stale: '参考基线已过期',
    screening_consistent: '筛查未见偏离（实验性）', screening_deviation: '指纹偏离，需复核',
    invalid_probe: '指纹响应不完整或格式不符', insufficient_data: '样本不足，无法判断',
    insufficient_resolution: '检验分辨率不足，无法判断', behavior_deviation: '本次服务行为显著偏离参考',
    no_detected_deviation: '本次未检出行为差异'
  };
  const names = {ok:'已完成', cancelled:'已取消后续请求', budget_exhausted:'预算不足，已暂停',
    unavailable:'暂不可用', disabled:'检测已关闭', idle:'等待下一轮', waiting_for_activity:'等待使用活动',
    running:'检测中', reference_required:'需要独立官方 API 对照', authentication_failed:'认证失败',
    rate_limited:'触发限流', unsupported_parameters:'参数不支持', network_error:'网络请求失败',
    invalid_response:'响应格式不支持', no_data:'未观察', observed_answers_correct:'本轮有效题均答对',
    screening_failure:'本轮存在答错项，待复测', insufficient_data:'样本不足，无法判断',
    incomplete_comparison:'存在缺失，比较不完整', degraded:'配对测试显示能力下降',
    inconclusive:'存在下降线索，证据不足', no_detected_degradation:'本次未检出能力下降',
    screen:'日常筛查', baseline:'官方指纹登记', identity_audit:'正式行为审计', capability_audit:'旧版配对能力审计',
    quality:'基础质量体检',quality_audit:'增强配对评测',context:'长上下文专项',reasoning:'推理档位比较',
    credential_required:'请补充专用 Key',queued:'排队中',finished:'已完成',cancelling:'正在停止',
    not_comparable:'条件不匹配，无法比较',historical_decline_signal:'历史下降线索（需复核）',
    basic_observation:'基础观察',matched_official_comparison:'同期官方对照',historical_reference:'历史参考',legacy_unverified:'旧版未验证',
    no_reference:'无匹配参考', assessment:'模型检测', identity_uncalibrated:'已取样，待校准',
    not_tested:'暂无型号对照', official_direct:'官方直连', capability_exam:'能力考试',
    exam_changed:'考试设置已变化，请重新确认', exam_unsupported:'此目标暂不支持能力考试',
    assessment_changed:'对照或预算设置已变化，请重新预览', reference_unavailable:'官方对照已失效'};
  const examMode = 'capability_exam';
  const examPapers = {120:'标准卷（120 题）',180:'加长卷（180 题）'};
  const sideNames = {reference:'官方参考', official_api:'官方直连', relay:'中转'};
  const wireNames={responses:'OpenAI Responses',chat:'Chat Completions',deepseek:'DeepSeek Chat',anthropic:'Anthropic Messages',gemini:'Gemini'};
  const familyNames={gpt:'GPT / Codex',deepseek:'DeepSeek',claude:'Claude',gemini:'Gemini',qwen:'Qwen',glm:'GLM',kimi:'Kimi',minimax:'MiniMax',grok:'Grok',mistral:'Mistral',llama:'Llama'};
  function formatCount(value) { return value == null || !Number.isFinite(value) ? '未知' : value.toLocaleString('zh-CN'); }
  function identityLabel(value) { return identityNames[value] || '尚无可比较结果'; }
  function intervalSeconds(value, unit) {
    const n = Number(value) * (unit === 'hours' ? 3600 : unit === 'minutes' ? 60 : 1);
    if (!Number.isFinite(n) || n <= 0) throw new Error('invalid_interval');
    return n;
  }
  function estimateRequests(mode, samples, hasReference=false) { return mode==='screen' ? 3 : samples * (mode === 'identity_audit' ? 10 : ['quality_audit','capability_audit'].includes(mode) ? 2 : mode==='reasoning' ? (hasReference ? 4 : 2) : 1); }
  function percent(value) { return Number.isFinite(value) ? (value*100).toFixed(1)+'%' : '无法判断'; }
  function qualityText(quality) { return !quality || quality.accuracy==null ? '未测 / 无有效证据' : percent(quality.accuracy)+(quality.interval ? `（${quality.interval.map(percent).join(' – ')}）` : ''); }
  const referenceErrors = {
    authentication_failed:'官方 Key 未通过认证，请检查 Key、权限及所选站点。',
    network_error:'暂时无法连接所选官方站点，请检查网络后重试。',
    rate_limited:'官方模型目录请求被限流，请稍后重试。',
    invalid_response:'官方模型目录返回了无法识别的结果，请稍后重试。',
    redirect_blocked:'官方模型目录请求发生重定向，已停止查询。',
    invalid_reference_preset:'请选择列表里的官方供应商。',
    reference_provider_mismatch:'所选官方供应商与中转声明的模型家族不匹配。',
    reference_model_mismatch:'在所选官方入口未找到同型号，请检查中转声明及官方 Key 权限。',
    reference_model_unavailable:'该官方 Key 或站点当前无法使用这个型号，请检查型号权限。',
    reference_model_retired:'官方已停用该型号。可继续单测中转。',
    reference_model_rerouted:'官方已将该请求型号转到另一模型，请重新选择参考。',
    reference_settings_mismatch:'两边的推理或请求设置不可比，请调整检测设置。',
    reference_changed:'目标设置已变化，请重新打开对照面板后再匹配。',
    target_not_found:'检测目标已移除，请刷新目标列表。',
    busy:'请先停止本轮检测，再保存官方参考。',
    unsupported_parameters:'两边的推理或请求设置不可比，请调整检测设置。',
    http_error:'官方模型目录暂时无法查询，请稍后重试。',
    models_unavailable:'官方模型目录暂时无法查询，请稍后重试。'
  };
  function presetLabel(presets, id) { return presets.find(preset => preset.id === id)?.label || '官方'; }
  function lifecycleNotice(event) {
    if (!event) return '';
    const from = '官方公告 · ' + event.effective_on + '（UTC）';
    if (event.state === 'rolling_alias') return `${from}更新滚动型号。中转版本需结合本轮响应核对。`;
    if (event.state === 'published_revision') return `${from}发布版本 ${event.revision}。中转实际版本需核对。`;
    if (event.state === 'rerouted' || event.state === 'retired') {
      const what = event.state === 'rerouted' ? '转到 ' + event.replacement : '退役';
      return `${from}${event.effective ? '起' : '计划'}${what}。请核对官方对照。`;
    }
    return '';
  }
  function referenceSummary(target, presets) {
    const plan = target.assessment_plan || {};
    const model = target.reference_model;
    const provider = presetLabel(presets, target.reference_preset);
    switch (plan.reference_state) {
      case 'reference_matched':
      case 'reference_pending': {
        if (!target.reference_preset) return '已匹配旧版同型号官方参考' + (model ? ' · ' + model : '');
        const mapping = target.model !== model ? '中转 ' + target.model + ' ↔ 官方 ' + model : model;
        const pending = plan.reference_state === 'reference_pending' ? ' · Key 待首次检测验证' : '';
        return '已匹配 ' + provider + (model ? ' · ' + mapping : '') + pending;
      }
      case 'official_direct': return '官方直连能力测试';
      case 'reference_missing': return '只测模型能力';
      case 'reference_key_required': return '请补充 ' + provider + ' Key · 本轮只测能力';
      case 'reference_mismatch': return (referenceErrors[target.reference_error] || '参考型号或请求设置不匹配') + ' · 本轮只测能力';
      case 'reference_unavailable': return (referenceErrors[target.reference_error] || '官方参考暂不可用') + ' · 本轮只测能力';
      default: return '正在读取设置';
    }
  }
  function targetLabel(data, item) {
    if (item.source_kind === 'official_api') return '官方直连';
    if (!item.target_id) return item.source_alias;
    const target = data.targets.find(target => target.target_id === item.target_id);
    return target ? data.display_names[target.source_alias] || target.source_alias : item.source_alias + '（已删除）';
  }
  function pairedReviewSummary(result, history) {
    if (!result?.review_of) return '';
    const source = history.find(row => row.job_id === result.review_of && row.target_id === result.target_id);
    const scores = pair => `${pair.valid_pairs} 对，中转 ${pair.target_correct}/${pair.valid_pairs}、官方 ${pair.reference_correct}/${pair.valid_pairs}。`;
    const initial = result.review_source_deleted ? '初筛记录已删除。'
      : source?.paired_result?.valid_pairs ? '初筛 ' + scores(source.paired_result) : '';
    const review = result.paired_result;
    const changed = source?.protocol_id && result.protocol_id && source.protocol_id !== result.protocol_id
      ? '复核使用了新的请求设置，两轮成绩仅供分别查看。' : '';
    return initial + (review?.valid_pairs ? '新题复核 ' + scores(review) : '新题复核暂未获得可比较的答题结果。') + changed;
  }
  function selectedTarget(targets, targetId) {
    return targets.find(target => target.target_id === targetId) || targets[0] || null;
  }
  function reportView(brief) {
    const value = brief || {};
    const view = {};
    for (const key of ['headline','observed','comparison','reference_note','identity','evaluated_at','next_step','limitations','comparison_boundary'])
      view[key] = typeof value[key] === 'string' ? value[key] : '';
    view.headline ||= '等待检测';
    for (const key of ['coverage','diagnostics','format_notes','task_summary','task_details','details','comparison_context'])
      view[key] = Array.isArray(value[key]) ? value[key].filter(item => typeof item === 'string') : [];
    view.score_tiles = Array.isArray(value.score_tiles) ? value.score_tiles.filter(item =>
      typeof item?.label === 'string' && typeof item?.score === 'string') : [];
    return view;
  }
  function historyEntry(data, index) {
    const record = data.history?.[index], report = data.history_reports?.[index];
    return record && report ? {record, report} : null;
  }
  function requestSummary(plan) {
    const total = formatCount(plan.required_requests) + ' 次请求';
    const bySide = Number.isSafeInteger(plan.target_requests) && Number.isSafeInteger(plan.reference_requests)
      ? total + `（目标 ${formatCount(plan.target_requests)} 次、官方参考 ${formatCount(plan.reference_requests)} 次）` : total;
    return plan.max_retry_requests > 0 ? bySide + `，断连时最多额外 ${formatCount(plan.max_retry_requests)} 次，计入预算` : bySide;
  }
  function examEstimateView(plan, current) {
    const setup = (name, model, effort, outputLimit) => `${name} ${model || '未指定'}（推理 ${effort || '服务默认'}，输出上限 ${formatCount(outputLimit)} token）`;
    const settings = [setup('中转', plan.model, plan.reasoning_effort, plan.max_output_tokens)];
    if (plan.model_family && plan.suite_version) settings.unshift(`${familyNames[plan.model_family] || plan.model_family} · 题集 ${plan.suite_version}`);
    if (plan.reference_requests) settings.push(setup('官方', plan.reference_model, plan.reference_reasoning_effort, plan.reference_max_output_tokens));
    const cost = `基础 ${formatCount(plan.required_requests)} 次（中转 ${formatCount(plan.target_requests)} 次、官方参考 ${formatCount(plan.reference_requests)} 次），最多重试 ${formatCount(plan.max_retry_requests)} 次，合计最多 ${formatCount(plan.max_requests)} 次。预留估算 ${formatCount(plan.estimated_tokens)} token，费用未知。`;
    let budget = null, shortfall = '';
    if (plan.status === 'budget_exhausted' && Number.isSafeInteger(plan.minimum_request_limit) && Number.isSafeInteger(plan.minimum_token_limit)) {
      const missingRequests = Math.max(0, plan.minimum_request_limit - current.request_limit);
      const missingTokens = Math.max(0, plan.minimum_token_limit - current.token_limit);
      budget = {requests:Math.max(current.request_limit, plan.minimum_request_limit), tokens:Math.max(current.token_limit, plan.minimum_token_limit)};
      shortfall = `当前每日预算还差 ${formatCount(missingRequests)} 次请求、${formatCount(missingTokens)} token。以下建议值包含今日已用和已预留额度。`;
    }
    const planId = plan.status === 'ok' && typeof plan.exam_plan_id === 'string' && plan.exam_plan_id ? plan.exam_plan_id : null;
    return {settings:settings.join(' · '), cost, budget, shortfall, planId};
  }
  const label = value => names[value] || identityNames[value] || '状态未知';
  function runLabel(result) {
    if (result.review_of) return '新题复核';
    const paper = result.mode === examMode && examPapers[result.task_count ?? result.sample_count];
    return paper ? '能力考试 · ' + paper : label(result.mode);
  }
  function historyMatches(result, filter) {
    if (filter === 'all') return true;
    if (filter === 'routine') return result.mode !== examMode;
    return result.mode === examMode && 'exam' + (result.task_count ?? result.sample_count) === filter;
  }
  function assessmentProgress(progress) {
    const sides = (progress?.exam_progress || []).map(side => `${sideNames[side.source_kind] || '目标'} ${side.completed}/${side.sample_count} 题`);
    const retry = progress?.retry;
    if (retry) {
      const side = sideNames[retry.source_kind] || '目标';
      return [...sides, `${side}正在重试第 ${retry.retry_question} 题（第 ${retry.retry_attempt} 次重试）`].join(' · ');
    }
    if (sides.length) return [...sides, `已发 ${progress.completed || 0} 次请求`].join(' · ');
    return `已尝试 ${progress?.completed || 0}/${progress?.total || 0} 次请求`;
  }
  function newAssessmentFailures(previous, data, afterDeletion=false) {
    if (!previous || afterDeletion) return [];
    const seen = new Set((previous.history || []).map(row => row.job_id));
    return (data.history || []).flatMap((row, index) => {
      const entry = historyEntry(data, index);
      return entry && (row.mode === examMode || row.mode === 'assessment' && row.failure_source) && row.job_id && !seen.has(row.job_id)
        && ['unavailable','budget_exhausted'].includes(row.status) ? [entry] : [];
    });
  }
  function exportSnapshot(data) {
    const {display_names, model_choices, reasoning_catalog, catalog_models, catalog_reasoning, catalog_wires, desktop, vault_available, settings_status, report_cards, history_reports, official_presets, feedback_environment, model_lifecycles, extended_review_outputs, desktop_updates, ...snapshot} = data;
    return snapshot;
  }
  function updateOffer(data, shown, blocked, manual) {
    const update = data?.desktop && data.desktop_updates;
    if (blocked || update?.status !== 'available') return null;
    const release = update.release;
    if (typeof release?.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(release.version)) return null;
    return manual || (update.automatic && !shown.has(release.version)) ? release : null;
  }
  const feedbackCodes = `catalog_not_found unsupported_schema source_unavailable dialog_busy models_unavailable
    authentication_failed network_error invalid_response redirect_blocked rate_limited http_error remote_error
    response_too_large credential_required vault_unavailable profiles_unavailable reference_required queue_full
    credential_too_large_for_vault unsupported_parameters busy invalid_model invalid_endpoint invalid_credential
    reference_provider_mismatch budget_exhausted assessment_changed exam_changed exam_unsupported invalid_samples
    batch_budget_is_reserved reference_model_unavailable reference_model_retired output_limit stream_interrupted
    empty_answer response_filtered incomplete_output answer_format recovered_format invalid_synthetic_case
    local_error request_failed reference_model_rerouted response_refused service_fallback malformed_tool_call`.split(/\s+/);
  const feedbackStages = ['local_service', 'import_configuration', 'import_target', 'model_catalog',
    'assessment_setup', 'assessment_run', 'exam_setup', 'exam_run'];
  const feedbackSuites = `assessment-v1 assessment-v2 assessment-v3 assessment-v4 exam-v1 exam-v2
    claude-exam-v1 gemini-exam-v1 fingerprint-v1 quality-v1 quality-v2 context-v1 legacy-v1`.split(/\s+/);
  // Keep this disclosure allowlist in sync with grading.SAFE_TEMPLATES.
  const feedbackTemplates = `gemini_grid_paths gemini_linear_system gemini_congruence gemini_set_expression
    gemini_stable_sort gemini_histogram_trace gemini_zip_trace gemini_modulo_trace
    gemini_clamp_repair gemini_chunk_repair gemini_filter_repair gemini_rotation_repair
    gemini_time_normalization gemini_unit_conversion gemini_csv_records gemini_ranked_ballot
    gemini_pivot_shape gemini_json_pointer gemini_multilingual_labels gemini_default_shape
    claude_assignment claude_precedence claude_truth_models claude_interval_choice
    claude_alias_trace claude_loop_else claude_slice_trace claude_finally_trace
    claude_lookup_repair claude_window_repair claude_partition_repair claude_merge_repair
    claude_document_revision claude_policy_exception claude_cross_reference claude_event_retraction
    claude_instruction_scope claude_projection claude_null_shape claude_quoted_extract
    constraints constraints_multi code code_branch repair repair_edges structured tool_args document dependency stack slice_repair
    tier_repair join policy nested tool_plan shortest_path schedule registers state_machine dedup_repair insertion_repair
    ledger interval_records grouped_shape sparse_shape`.split(/\s+/);
  const feedbackGrading = `ambiguous_answer duplicate_keys missing_answer missing_fields unexpected_fields answer_type
    invalid_json nonfinite_number answer_too_large answer_too_deep too_many_candidates`.split(/\s+/);
  const feedbackSides = ['relay', 'reference', 'official_api'];
  const feedbackChoice = (value, choices) => choices.includes(value) ? value : undefined;
  const feedbackNumber = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max ? value : undefined;
  function feedbackItems(record) {
    if (!Array.isArray(record?.item_results)) return [];
    return record.item_results.slice(0, 400).flatMap(item => {
      const question = feedbackNumber(item?.question_number, 1, 200);
      const side = feedbackChoice(item?.source_kind, feedbackSides);
      if (!question || !side || !feedbackNumber(item?.attempts, 1, 3)) return [];
      return [{
        question_number:question, source_kind:side,
        template:feedbackChoice(item.template, feedbackTemplates),
        seed:feedbackNumber(item.seed, 0, 2 ** 31 + 199),
        difficulty:feedbackNumber(item.difficulty, 1, 4),
        correct:typeof item.correct === 'boolean' ? item.correct : undefined,
        format_state:typeof item.correct === 'boolean' || item.error_code === 'answer_format'
          ? feedbackChoice(item.format_state, ['valid', 'answer_format', 'recovered_format']) : undefined,
        grading_issue:feedbackChoice(item.grading_issue, feedbackGrading),
        error_code:feedbackChoice(item.error_code, feedbackCodes)
      }];
    });
  }
  function feedbackSummary(environment={}, record={}, failure=null, itemIndex=null) {
    const stage = feedbackChoice(failure?.stage, feedbackStages);
    const items = feedbackItems(record);
    const item = failure
      ? items.find(row => row.question_number === record.failure_question && row.source_kind === record.failure_source)
      : items[feedbackNumber(itemIndex, 0, 399)];
    const paired = record.paired_result;
    const pairs = feedbackNumber(paired?.valid_pairs, 1, 200);
    const valid = feedbackNumber(record.capability_valid, 1, 200);
    const scores = !failure ? {
      valid_pairs:pairs,
      target_correct:feedbackNumber(paired?.target_correct, 0, pairs),
      reference_correct:feedbackNumber(paired?.reference_correct, 0, pairs),
      relay_valid:valid,
      relay_correct:feedbackNumber(record.capability_correct, 0, valid)
    } : null;
    const info = {
      os:feedbackChoice(environment.system, ['windows', 'macos', 'linux', 'other']) || 'unknown',
      app_version:typeof environment.version === 'string' && /^[0-9]{1,5}(?:\.[0-9]{1,5}){2}(?![\s\S])/.test(environment.version)
        ? environment.version : 'unknown',
      stage,
      mode:feedbackChoice(record.mode, ['assessment', examMode, 'screen', 'quality', 'quality_audit', 'context',
        'reasoning', 'baseline', 'identity_audit', 'capability_audit']),
      error_code:failure ? feedbackChoice(failure.code, feedbackCodes) || 'request_failed' : undefined,
      suite_version:feedbackChoice(record.suite_version, feedbackSuites),
      model_family:feedbackChoice(record.model_family, Object.keys(familyNames).concat('unknown')),
      task_seed:feedbackNumber(record.task_seed, 0, 2 ** 31 - 1),
      task_count:feedbackNumber(record.task_count, 1, 200),
      failure_source:failure ? feedbackChoice(record.failure_source, feedbackSides) : undefined,
      failure_question:failure ? feedbackNumber(record.failure_question, 1, 200) : undefined,
      scores:scores && Object.values(scores).some(value => value !== undefined) ? scores : undefined,
      item
    };
    return JSON.stringify(info, null, 2);
  }
  function reasoningOptions(current, model, wire, catalog={}) {
    const id = model || '';
    const reviewed = /^(gpt-|gpt5\.6sol$|codex|o[134]|claude-|deepseek-|gemini-)/i.test(id.split('/').pop());
    const allowed = reviewed ? (catalog[id]?.[wire] || []) : ['none','minimal','low','medium','high','xhigh','max'];
    const options = [{value:'',label:'模型默认',disabled:false}, ...allowed.map(value=>({value,label:value,disabled:false}))];
    if (current && !allowed.includes(current)) {
      const mapped = {minimal:'low',medium:'high',xhigh:'high'}[current];
      const alias = /^deepseek-/.test(id) && ['deepseek','chat'].includes(wire) && mapped && allowed.includes(mapped);
      options.push({value:current,label:alias ? `${current} · 兼容别名，供应商映射为 ${mapped}` : current+' · 此型号/协议未核实，请重新选择',disabled:!alias});
    }
    return options;
  }
  function historySelection(data, selected, filter) {
    const visible = new Set(data.history.filter(row => historyMatches(row, filter)).map(row => row.record_id));
    return [...selected].filter(id => id && visible.has(id));
  }
  function pruneDeletedHistory(data, scope, remaining) {
    const removed = new Set(scope.all ? data.history.map(row => row.record_id) : scope.record_ids);
    const removedJobs = new Set(data.history.filter(row => removed.has(row.record_id)).map(row => row.job_id).filter(Boolean));
    const cards = {...data.report_cards};
    const sourceNote = brief => ({...brief,coverage:[...(brief?.coverage || []),'这次复核的初筛记录已删除，复核结果独立保留。']});
    const targets = data.targets.map(target => {
      if (scope.all || removed.has(target.last_result?.record_id)) {
        delete cards[target.source_alias];
        return {...target,last_result:null,review_available:false,review_job_id:null};
      }
      let updated = removedJobs.has(target.review_job_id) ? {...target,review_available:false,review_job_id:null} : target;
      if (removedJobs.has(target.last_result?.review_of)) {
        updated = {...updated,last_result:{...target.last_result,review_source_deleted:true}};
        if (cards[target.source_alias]) cards[target.source_alias] = sourceNote(cards[target.source_alias]);
      }
      return updated;
    });
    return {...data,targets,report_cards:cards,history_count:remaining,
      history:data.history.filter(row => !removed.has(row.record_id)).map(row => removedJobs.has(row.review_of) ? {...row,review_source_deleted:true} : row),
      history_reports:data.history_reports.flatMap((brief, index) => removed.has(data.history[index].record_id) ? []
        : [removedJobs.has(data.history[index].review_of) ? sourceNote(brief) : brief])};
  }
  const exported = {formatCount, identityLabel, intervalSeconds, estimateRequests, exportSnapshot, qualityText, referenceSummary, targetLabel, pairedReviewSummary, selectedTarget, reportView, historyEntry, requestSummary, assessmentProgress, newAssessmentFailures, examEstimateView, runLabel, historyMatches, historySelection};
  exported.pruneDeletedHistory = pruneDeletedHistory;
  exported.reasoningOptions = reasoningOptions;
  exported.feedbackSummary = feedbackSummary;
  exported.lifecycleNotice = lifecycleNotice;
  exported.updateOffer = updateOffer;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
  if (typeof document === 'undefined') return;
  const $ = id => document.getElementById(id);
  function renderReport(container, brief, record) {
    const view = reportView(brief);
    const signature = JSON.stringify([view, record?.record_id]);
    if (container.dataset.report === signature) return;
    container.dataset.report = signature;
    // Preserve disclosure state across polling; every dynamic value is text.
    const expanded = container.querySelector('details')?.open || false;
    container.replaceChildren();
    function text(parent, tag, value, cls='') {
      if (!value) return;
      const node = document.createElement(tag); node.className = cls; node.textContent = value; parent.append(node);
      return node;
    }
    const heading = document.createElement('div'); heading.className = 'report-heading'; container.append(heading);
    const lead = document.createElement('div'); lead.className = 'report-copy'; heading.append(lead);
    text(lead, 'p', '实验性 · ' + (view.evaluated_at ? new Date(view.evaluated_at).toLocaleString() : '尚无检测时间'), 'report-time muted');
    text(lead, 'h3', view.headline, 'verdict');
    text(lead, 'p', view.observed, 'report-observed');
    if (view.score_tiles.length) {
      const tiles = document.createElement('div'); tiles.className = 'paired-scores'; heading.append(tiles);
      view.score_tiles.forEach((tile, index) => {
        const tileNode = document.createElement('div'); tileNode.className = index ? 'paired-score' : 'paired-score relay-score';
        text(tileNode, 'span', tile.label, 'score-label'); text(tileNode, 'strong', tile.score, 'score-value'); tiles.append(tileNode);
      });
    }
    text(container, 'p', view.reference_note || view.comparison, 'report-comparison-summary');
    view.comparison_context.forEach(line => text(container, 'p', line, 'report-coverage'));
    text(container, 'p', view.comparison_boundary, 'report-boundary');
    view.coverage.forEach(line => text(container, 'p', line, 'report-coverage'));
    if (view.diagnostics.length) {
      const list = document.createElement('ul'); list.className = 'diagnostics'; container.append(list);
      view.diagnostics.forEach(line => text(list, 'li', line));
    }
    view.format_notes.forEach(line => text(container, 'p', line, 'format-note muted'));
    text(container, 'p', view.next_step, 'report-next-step');
    text(container, 'p', view.limitations, 'report-limits muted');
    if (view.task_summary.length) {
      text(container, 'h4', '能力分项与专项结果');
      const list = document.createElement('ul'); list.className = 'report-tasks'; container.append(list);
      view.task_summary.forEach(line => text(list, 'li', line));
    }
    if (brief) {
      const details = document.createElement('details'); details.className = 'professional'; details.open = expanded;
      text(details, 'summary', '专业详情'); text(details, 'p', view.identity);
      [...view.details, ...view.task_details].forEach(line => text(details, 'p', line)); container.append(details);
    }
    if (brief && record) {
      const failure = ['unavailable', 'budget_exhausted'].includes(record.status) ? runFailure(record) : null;
      container.append(feedbackButton(failure ? '反馈这个故障' : '反馈这道题或这份结论', record, failure));
    }
  }
  function openHistoryReport(entry) {
    $('historyReportTitle').textContent = '历史报告 · ' + (entry.record.source_alias || '历史目标') + ' · ' + (entry.record.model || '');
    renderReport($('historyReportContent'), entry.report, entry.record);
    $('historyReportDialog').showModal();
  }
  let state = null, pollRequest = null, pollTimer = null, noticeId = null, audit = null, catalogSignature = '', desktopNotifications = false;
  let selectedHistory = new Set(), historyDeleteScope = null, historyDeleting = false, deletionRefreshPending = false;
  let referenceTargetId = null, deleteTargetId = null, selectedTargetId = null;
  const targetPicker = $('targetPicker'), targetPickerField = $('targetPickerField');
  function runFailure(record) {
    return {stage:record.mode === examMode ? 'exam_run' : 'assessment_run', code:record.error_code || record.status};
  }
  function feedbackButton(label, record, failure) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'feedback-entry';
    button.textContent = label;
    button.addEventListener('click', () => openFeedback(record, failure));
    return button;
  }
  function showFailure(node, text, stage, code) {
    node.textContent = text;
    node.append(feedbackButton('反馈这个故障', {}, {stage, code}));
  }
  function message(text, error, stage, code) {
    const node = $('message');
    if (error && stage) showFailure(node, text, stage, code);
    else node.textContent = text;
    node.classList.toggle('error', Boolean(error));
  }
  function openFeedback(record, failure) {
    const dialog = $('feedbackDialog');
    const picker = $('feedbackItem');
    const items = failure ? [] : feedbackItems(record);
    $('feedbackTitle').textContent = failure ? '反馈这个故障' : '反馈这道题或这份结论';
    picker.replaceChildren(new Option('整份结论', ''));
    items.forEach((item, index) => {
      const side = sideNames[item.source_kind];
      picker.add(new Option(`第 ${item.question_number} 题 · ${side}`, String(index)));
    });
    $('feedbackItemField').hidden = !items.length;
    const preview = () => {
      $('feedbackPreview').value = feedbackSummary(state?.feedback_environment, record, failure, picker.value ? Number(picker.value) : null);
      $('feedbackCopyStatus').textContent = '';
    };
    picker.onchange = preview;
    $('feedbackIssueUrl').value = 'https://github.com/liudabo-art/Codex-Lens/issues/new?template='
      + (failure ? 'bug-report.yml' : 'report-feedback.yml');
    preview();
    if (!dialog.open) dialog.showModal();
  }
  async function copyFeedbackField(field, copied) {
    try {
      await navigator.clipboard.writeText(field.value);
      $('feedbackCopyStatus').textContent = copied;
    } catch (_) {
      field.focus();
      field.select();
      $('feedbackCopyStatus').textContent = '已选中文本，请使用系统复制快捷键。';
    }
  }
  $('copyFeedbackPreview').addEventListener('click', () => copyFeedbackField($('feedbackPreview'), '已复制摘要。'));
  $('copyFeedbackIssueUrl').addEventListener('click', () => copyFeedbackField($('feedbackIssueUrl'), '已复制表单网址。'));
  async function post(route, data) {
    const response = await fetch(route, {method:'POST', headers:{'Content-Type':'application/json','X-Relay-Request':'1'}, body:JSON.stringify(data), cache:'no-store'});
    const result = await response.json();
    if (!response.ok || result.ok === false) throw new Error(result.error || 'request_failed');
    return result;
  }
  const errors = {catalog_not_found:'未在常见位置找到配置，请点击“手动选择配置文件”。', unsupported_schema:'这个配置版本暂不支持，未导入。',
    source_unavailable:'文件不可读，请确认所选配置文件。', dialog_busy:'已有文件选择窗口，请先完成或取消。',
    models_unavailable:'中转不支持模型列表查询，请使用导入配置中的模型。', authentication_failed:'专用 Key 未通过认证，请检查。',
    network_error:'无法连接中转，请检查地址和网络。', invalid_response:'中转返回的模型列表格式不支持。',
    redirect_blocked:'模型列表请求发生重定向，已阻止。',rate_limited:'请求被限流，请降低频率后重试。',http_error:'供应商返回服务错误，请稍后重试。',remote_error:'供应商返回错误或拦截了响应。',response_too_large:'响应超出本地大小限制，已停止读取。',credential_required:'请先在目标卡片补充专用 Key。',
    vault_unavailable:'系统凭据库不可用。取消保存 Key 后可以只在本次运行使用。',profiles_unavailable:'私人配置不可读，已停止写入以保护原文件。',
    reference_required:'此模式需要独立官方 API Key，请在目标卡片补充。',queue_full:'队列已满，请等待或取消部分任务。',
    credential_too_large_for_vault:'此 Key 超过系统凭据库限制，可取消保存 Key 后使用。',unsupported_parameters:'供应商不接受当前参数；请调整协议或推理档位后重试。',
    busy:'请等待当前检测结束，再保存目标设置。',invalid_model:'请先选择检测模型。',invalid_endpoint:'请检查 API 地址。',
    invalid_credential:'目标 Key 格式有误，请重新粘贴后重试。',
    reference_provider_mismatch:referenceErrors.reference_provider_mismatch,
    official_direct:'当前目标为官方直连，可以直接测试能力。',
    budget_exhausted:'本轮预估超过剩余预算。请调整下方每日预算或稍后再测。',
    assessment_changed:'检测设置已变化，请查看更新后的请求量再开始。',
    exam_changed:'考试条件或预算已变化，请重新估算并确认。',
    exam_unsupported:'当前目标不支持能力考试。请检查是否为 GPT / Codex、Claude、DeepSeek 或 Gemini 中转。',
    invalid_samples:'请选择 120 题标准卷或 180 题加长卷。',
    batch_budget_is_reserved:'其他任务已预留预算。请提高额度或等待任务结束。'};
  errors.unsupported_review_output_limit = '该型号或协议暂不支持此复核输出上限。';
  errors.reference_model_rerouted = referenceErrors.reference_model_rerouted;
  errors.reference_model_retired = referenceErrors.reference_model_retired;
  async function action(route, data, success) {
    try { const result = await post(route, data); message(result.cancelled ? '已取消选择，配置保持不变。' : success || '已更新'); await poll(); return result; }
    catch (error) {
      const stage = {catalog:'import_configuration', 'desktop/catalog':'import_configuration', catalog_select:'import_target', models:'model_catalog'}[route];
      message(errors[error.message] || '操作未完成。请检查输入、目标状态及是否已有检测正在运行。', true, stage, error.message);
      return null;
    }
  }
  async function busy(button, work) {
    if (button.dataset.pending) return;
    button.dataset.pending = '1';
    const text = button.textContent; button.disabled = true; button.textContent = '正在处理…';
    try { return await work(); } finally { delete button.dataset.pending; button.disabled = false; button.textContent = text; }
  }
  function setModels(select, models, selected, placeholder='请选择模型') {
    const all = [...new Set([...(selected ? [selected] : []), ...models])]; select.replaceChildren();
    const empty = document.createElement('option'); empty.value = ''; empty.textContent = placeholder; select.append(empty);
    all.forEach(id => { const option = document.createElement('option'); option.value = id; option.textContent = id; select.append(option); });
    select.value = selected || '';
  }
  function setReasoning(select, value, model, wire) {
    select.replaceChildren();
    reasoningOptions(value,model,wire,state?.reasoning_catalog).forEach(item => {
      const option = new Option(item.label,item.value); option.disabled = item.disabled; select.append(option);
    });
    select.value = value || '';
  }
  function reasoningSelect(value, model, wire) {
    const select = document.createElement('select');
    setReasoning(select,value,model,wire); return select;
  }
  function cell(row, value) { const td = document.createElement('td'); td.textContent = value; row.append(td); }
  function sameTarget(item, target) {
    return item?.target_id ? item.target_id === target.target_id : item?.source_alias === target.source_alias;
  }
  function activeJob(target) {
    return (state.jobs || []).find(job => sameTarget(job, target) && ['queued','running','cancelling'].includes(job.state));
  }
  function runningTarget(target) {
    return ['running','cancelling'].includes(activeJob(target)?.state)
      || Boolean(state.busy && sameTarget(state.progress, target));
  }
  function showTarget(targetId) {
    const target = selectedTarget(state.targets, targetId);
    selectedTargetId = target?.target_id ?? null;
    const card = target && $('target-' + target.source_alias);
    const parent = card?.querySelector('.start-row') || $('targetPickerHome');
    const pickerFocused = document.activeElement === targetPicker;
    const moved = targetPickerField.parentElement !== parent;
    if (moved) parent.prepend(targetPickerField);
    targetPickerField.hidden = !card;
    if (targetPicker.value !== selectedTargetId) targetPicker.value = selectedTargetId || '';
    $('targets').querySelectorAll('.target').forEach(item => { item.hidden = item !== card; });
    if (pickerFocused && moved && card) targetPicker.focus({preventScroll:true});
    return card;
  }
  function renderTargetPicker(data) {
    const options = data.targets.map(target => [target.target_id, data.display_names[target.source_alias] || target.source_alias]);
    const signature = JSON.stringify(options);
    if (targetPicker.dataset.signature !== signature) {
      targetPicker.dataset.signature = signature;
      targetPicker.replaceChildren(...options.map(([id, name]) => new Option(name, id)));
    }
    showTarget(selectedTargetId);
  }
  async function showAddedTarget(alias) {
    if (!state.targets.some(target => target.source_alias === alias)) await refreshState();
    const target = state.targets.find(item => item.source_alias === alias);
    if (!target) return;
    const card = showTarget(target.target_id);
    card?.scrollIntoView({block:'start'});
    card?.querySelector('.start-assessment').focus({preventScroll:true});
  }
  targetPicker.addEventListener('change', () => showTarget(targetPicker.value));
  function targetCard(target) {
    const card = document.createElement('article'); card.className = 'target'; card.id = 'target-' + target.source_alias;
    card.dataset.targetId = target.target_id;
    card.innerHTML = `
      <div class="target-toolbar">
        <div class="start-row">
          <div class="model-field"></div>
          <div class="match-field"><span class="toolbar-label">官方匹配</span><span class="match-hint"></span></div>
          <p class="plan-hint muted" role="status"></p>
          <p class="lifecycle-hint muted" role="status" hidden></p>
          <div class="start-actions"><button class="primary start-assessment">开始检测</button><button type="button" class="start-exam" hidden>能力考试</button></div>
        </div>
        <div class="target-top">
          <div class="target-context"><div class="target-name"></div><div class="target-model"></div></div>
          <div class="target-top-actions"><span class="pill"></span><button class="open-reference">补充官方参考</button>
            <button class="cancel-target" hidden>停止本轮检测</button>
            <details class="target-menu"><summary aria-label="目标操作">⋯</summary><button type="button" class="delete-target">删除检测目标</button></details>
          </div>
        </div>
        <p class="start-feedback" role="status" hidden></p>
        <p class="target-action-status dialog-feedback" role="status"></p>
      </div>
      <section class="report-summary" aria-label="检测结论">
        <div class="shared-report"></div>
        <p class="review-context"></p>
        <div class="actions review-actions" hidden><button type="button" class="review-assessment">预览 40 对新题的复核预算</button></div>
      </section>` +
      '<details class="credentialSettings"><summary>管理目标 Key</summary><form class="credentialForm" autocomplete="off"><div class="form-grid"><label>目标 API Key<input name="api_key" type="password" autocomplete="off" required></label></div><label class="checkbox"><input name="save_credentials" type="checkbox">存入系统凭据库</label><button type="submit">保存目标 Key</button><p class="muted">锁定时，填入 Key 后可直接点「开始检测」。勾选保存后，下次启动会自动解锁。</p></form></details>' +
      '<details class="target-advanced"><summary>检测设置与专项测试</summary><div class="settings-fields"></div><div class="controls"><label class="checkbox"><input class="enabled" type="checkbox">开启周期检测</label><div class="control-pair"><label>检测间隔<input class="interval" type="number" min="0.001" step="any" value="15"></label><label>单位<select class="unit"><option value="minutes">分钟</option><option value="seconds">秒</option><option value="hours">小时</option></select></label></div><label class="checkbox"><input class="activeOnly" type="checkbox" checked>仅使用时检测</label><button class="saveControl">保存设置</button></div>' +
      '<div class="actions"><button data-mode="assessment">增加检测样本</button><button data-mode="context">长上下文专项</button><button data-mode="reasoning">推理档位比较</button><button data-mode="baseline">登记旧版指纹</button><button data-mode="identity_audit">实验行为审计</button><button class="activeNow">标记正在使用</button></div></details>';
    card.querySelector('.target-name').textContent = state.display_names[target.source_alias] || '未命名测试';
    card.querySelector('.target-model').textContent = target.model;
    const settings = document.createElement('div'); settings.className = 'form-grid target-settings';
    const nameLabel = document.createElement('label'); nameLabel.textContent = '测试名称';
    const nameInput = document.createElement('input'); nameInput.className = 'displayName'; nameInput.maxLength = 60; nameInput.value = state.display_names[target.source_alias] || '未命名测试'; nameLabel.append(nameInput);
    const modelLabel = document.createElement('label'); modelLabel.textContent = '检测模型';
    const modelSelect = document.createElement('select'); modelSelect.className = 'modelChoice'; setModels(modelSelect,state.model_choices[target.source_alias] || [],target.model); modelLabel.append(modelSelect);
    const effortLabel = document.createElement('label'); effortLabel.textContent = '推理档位'; const effort = reasoningSelect(target.reasoning_effort,target.model,target.wire_api); effort.className = 'effort'; effortLabel.append(effort);
    const outputLabel = document.createElement('label'); outputLabel.textContent = '输出 token 上限';
    const outputLimit = document.createElement('input'); outputLimit.className = 'outputLimit'; outputLimit.type = 'number';
    outputLimit.min = '128'; outputLimit.max = '16384'; outputLimit.step = '1'; outputLimit.required = true;
    outputLimit.value = target.max_output_tokens ?? 2048; outputLabel.append(outputLimit);
    const outputHint = document.createElement('small'); outputHint.className = 'muted';
    outputHint.textContent = '推理也可能占用输出额度。调整后需重新匹配官方参考，并重新确认考试预算。'; outputLabel.append(outputHint);
    const wireLabel = document.createElement('label'); wireLabel.textContent = '请求协议';
    const wire = document.createElement('select'); wire.className = 'wireChoice';
    Object.entries(wireNames).forEach(([value, title]) => wire.add(new Option(title, value)));
    wire.value = target.wire_api; wireLabel.append(wire);
    [modelSelect,wire].forEach(control=>control.addEventListener('change',()=>setReasoning(effort,effort.value,modelSelect.value,wire.value)));
    const buttons = document.createElement('div'); buttons.className = 'actions';
    const refresh = document.createElement('button'); refresh.textContent = '刷新模型列表';
    refresh.addEventListener('click', () => busy(refresh, async () => {
      const result = await action('models',{source_alias:target.source_alias},'模型列表已读取。');
      if (result) setModels(modelSelect,result.models,modelSelect.value);
    }));
    const save = document.createElement('button'); save.textContent = '保存名称与模型参数';
    save.addEventListener('click', () => busy(save, async () => {
      if (!outputLimit.reportValidity()) return;
      const result = await action('target_options',options(),'已保存检测设置。');
      if (result) { card.querySelector('.target-name').textContent = nameInput.value; card.querySelector('.target-model').textContent = modelSelect.value; delete card.dataset.dirty; }
    }));
    function options() { return {source_alias:target.source_alias,display_name:nameInput.value,model:modelSelect.value,reasoning_effort:effort.value,wire_api:wire.value,max_output_tokens:Number(outputLimit.value)}; }
    buttons.append(refresh,save); settings.append(nameLabel,effortLabel,outputLabel,wireLabel,buttons);
    card.querySelector('.settings-fields').append(settings);
    card.querySelector('.model-field').append(modelLabel);
    const credentialDetails = card.querySelector('.credentialSettings');
    const credentialForm = card.querySelector('.credentialForm');
    let savingKey = null;
    function saveTargetKey() {
      if (!savingKey) {
        const fields = credentialForm.elements;
        savingKey = post('credentials', {source_alias:target.source_alias, api_key:fields.api_key.value.trim(),
          save_credentials:!fields.save_credentials.disabled && fields.save_credentials.checked}).then(() => {
          credentialForm.reset();
        }).finally(() => { savingKey = null; });
      }
      return savingKey;
    }
    const referenceButton = card.querySelector('.open-reference');
    referenceButton.addEventListener('click', () => busy(referenceButton, async () => {
      if (!outputLimit.reportValidity()) return;
      if (card.dataset.dirty) {
        if (!await action('target_options', options(), '已应用当前模型、名称与推理档位。')) return;
        delete card.dataset.dirty;
        await refreshState();
        if (state.targets.find(item => item.target_id === target.target_id)?.model !== modelSelect.value) {
          return message('暂时无法确认已保存的型号，请刷新后再补充官方参考。', true);
        }
      }
      openReference(target.target_id);
    }));
    card.querySelector('.delete-target').addEventListener('click', () => openDelete(target, card));
    card.querySelector('.cancel-target').addEventListener('click', event => busy(event.currentTarget, async () => {
      const job = activeJob(target);
      if (job || runningTarget(target)) await action('cancel', job ? {job_id:job.job_id} : {}, '已请求停止后续检测。');
    }));
    const start = card.querySelector('.start-assessment');
    start.addEventListener('click', () => busy(start, async () => {
      if (!outputLimit.reportValidity()) return;
      const feedback = card.querySelector('.start-feedback');
      feedback.hidden = false;
      feedback.textContent = '正在检查设置和预算…';
      try {
        const current = state.targets.find(t => t.target_id === target.target_id);
        if (!current) {
          feedback.textContent = '此检测目标已移除，请刷新列表。';
          return;
        }
        if (!current.credential_ready) {
          if (!savingKey && !credentialForm.elements.api_key.value.trim()) {
            credentialDetails.open = true; credentialForm.elements.api_key.focus();
            feedback.textContent = '请填写目标 API Key，再点「开始检测」。';
            return;
          }
          feedback.textContent = '正在解锁目标…';
          await saveTargetKey();
          await refreshState();
        }
        if (card.dataset.dirty) {
          await post('target_options', options());
          delete card.dataset.dirty;
        }
        const plan = await post('estimate', {source_alias:target.source_alias,mode:'assessment'});
        if (plan.status !== 'ok') {
          showFailure(feedback, errors[plan.status] || '当前设置暂时无法开始检测。', 'assessment_setup', plan.status);
          return;
        }
        if (plan.required_requests !== current.assessment_plan.required_requests) {
          feedback.textContent = '模型或参考设置已更新，请查看新的请求量后再次开始。';
          await poll();
          return;
        }
        await post('run', {source_alias:target.source_alias,mode:'assessment',expected_requests:plan.required_requests});
        feedback.textContent = '已提交检测，正在等待结果。';
        await poll();
      } catch (error) {
        showFailure(feedback, errors[error.message] || '暂时无法提交检测，请检查本机服务后重试。', 'assessment_setup', error.message);
      }
    }));
    const examButton = card.querySelector('.start-exam');
    examButton.addEventListener('click', () => busy(examButton, async () => {
      if (!outputLimit.reportValidity()) return;
      const feedback = card.querySelector('.start-feedback');
      feedback.hidden = false;
      try {
        const current = state.targets.find(item => item.target_id === target.target_id);
        if (!current?.exam_available) throw new Error('exam_unsupported');
        if (!current.credential_ready) {
          if (!savingKey && !credentialForm.elements.api_key.value.trim()) {
            credentialDetails.open = true;
            credentialForm.elements.api_key.focus();
            feedback.textContent = '请填写目标 API Key，再点「能力考试」。';
            return;
          }
          feedback.textContent = '正在解锁目标…';
          await saveTargetKey();
        }
        if (card.dataset.dirty) {
          await post('target_options', options());
          delete card.dataset.dirty;
        }
        await refreshState();
        const updated = state.targets.find(item => item.target_id === target.target_id);
        if (!updated?.exam_available) throw new Error('exam_unsupported');
        if (!updated.credential_ready) throw new Error('credential_required');
        if (activeJob(updated) || runningTarget(updated)) throw new Error('busy');
        feedback.hidden = true;
        openExam(updated);
      } catch (error) {
        showFailure(feedback, errors[error.message] || '暂时无法打开考试，请检查本机服务后重试。', 'exam_setup', error.message);
      }
    }));
    credentialForm.addEventListener('submit', event => {
      event.preventDefault();
      busy(credentialForm.querySelector('button[type=submit]'), async () => {
        const feedback = card.querySelector('.start-feedback');
        feedback.hidden = false;
        try {
          await saveTargetKey();
          feedback.textContent = '目标 Key 已更新，可以开始检测。';
          await refreshState();
        } catch (error) {
          feedback.textContent = errors[error.message] || '无法更新目标 Key，请检查本机服务后重试。';
        }
      });
    });
    card.querySelector('.interval').value = target.interval_seconds / 60;
    [nameInput,modelSelect,effort,wire,outputLimit].forEach(input => input.addEventListener('input', () => { card.dataset.dirty = '1'; }));
    card.querySelector('.enabled').addEventListener('change', async event => {
      const result = await action('control', {source_alias:target.source_alias, enabled:event.target.checked}, event.target.checked ? '周期检测已开启，后续按间隔和活跃条件运行。' : '已停止后续检测请求，用量观察继续。');
      if (!result) event.target.checked = !event.target.checked;
    });
    card.querySelector('.saveControl').addEventListener('click', async () => {
      try {
        const result = await action('control', {source_alias:target.source_alias,
          interval_seconds:intervalSeconds(card.querySelector('.interval').value, card.querySelector('.unit').value),
          active_only:card.querySelector('.activeOnly').checked}, '间隔与活跃条件已保存，历史证据保持不变。');
      } catch (_) { message('检测间隔需要是大于零的数字。', true); }
    });
    card.querySelector('.activeNow').addEventListener('click', () => action('active', {source_alias:target.source_alias}, '已标记本渠道正在使用，有效期 30 分钟。'));
    card.querySelector('.review-assessment').addEventListener('click', () => {
      const current = state.targets.find(item => item.target_id === target.target_id);
      if (!current?.review_available || card.dataset.dirty || activeJob(target) || runningTarget(target)) {
        return message('检测设置或结果已变化，请确认当前设置后再检测。', true);
      }
      const reviewId = current.review_job_id || current.last_result?.job_id;
      if (reviewId) openAudit(target.source_alias, 'assessment', reviewId);
    });
    card.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', async () => {
      if (!outputLimit.reportValidity()) return;
      if (card.dataset.dirty) {
        const saved = await action('target_options',options(),'已应用当前模型、名称与推理档位。');
        if (!saved) return;
        card.querySelector('.target-name').textContent = nameInput.value; card.querySelector('.target-model').textContent = modelSelect.value;
        delete card.dataset.dirty;
      }
      openAudit(target.source_alias, button.dataset.mode);
    }));
    return card;
  }
  function render(data, authoritative=true) {
    const failures = newAssessmentFailures(state, data, historyDeleting || deletionRefreshPending);
    if (authoritative) deletionRefreshPending = false;
    state = data;
    refreshFormEfforts();
    const u = data.usage, b = data.budget;
    $('probeTokens').textContent = formatCount(u.probe_tokens);
    $('referenceTokens').textContent = formatCount(u.reference_tokens);
    $('probeRequests').textContent = `${formatCount(u.probe_requests)} 次请求 · ${formatCount(u.unknown_usage)} 次消耗未核实`;
    $('referenceRequests').textContent = `${formatCount(u.reference_requests)} 次请求 · 与业务用量分开记账`;
    $('directTokens').textContent = formatCount(u.direct_probe_tokens ?? 0);
    $('directRequests').textContent = formatCount(u.direct_probe_requests ?? 0) + ' 次请求';
    $('requestCount').textContent = `${formatCount(b.requests)} / ${formatCount(b.request_limit)}`;
    $('budgetState').textContent = `估算已用 ${formatCount(b.estimated_tokens)} / ${formatCount(b.token_limit)} token`;
    $('workerState').textContent = data.busy ? '正在运行：' + label(data.running_mode) : '检测默认关闭 · 可手动立即检查';
    const targets = $('targets');
    const targetIds = new Set(data.targets.map(target => target.target_id));
    targets.querySelectorAll('.target').forEach(card => {
      if (!targetIds.has(card.dataset.targetId)) {
        if (card.contains(targetPickerField)) $('targetPickerHome').append(targetPickerField);
        card.remove();
      }
    });
    if (data.targets.length) targets.querySelector('.empty')?.remove();
    else if (!targets.querySelector('.empty')) {
      const empty = document.createElement('p'); empty.className = 'empty';
      empty.textContent = '还没有检测目标。添加地址和专用 API Key，或从配置导入。';
      targets.append(empty);
    }
    data.targets.forEach(target => {
      let card = $('target-' + target.source_alias);
      if (!card) { card = targetCard(target); targets.append(card); }
      const official = target.source_kind === 'official_api';
      const plan = target.assessment_plan || {};
      const job = activeJob(target);
      const running = runningTarget(target);
      const family = familyNames[target.model_family];
      const profile = ['gpt','deepseek','claude','gemini'].includes(target.model_family)
        ? family + ' 测试方案' : (family ? family + ' · ' : '') + '通用能力题';
      card.querySelector('.target-name').textContent = data.display_names[target.source_alias] || '检测目标';
      card.querySelector('.target-model').textContent = (official ? 'DeepSeek 官方直连' : '中转') + ' · ' + target.model + ' · ' + profile;
      card.querySelector('.pill').textContent = target.status === 'disabled' ? '周期检测关闭' : label(target.status);
      card.querySelector('.enabled').checked = target.enabled;
      if (!card.dataset.dirty && !card.contains(document.activeElement)) {
        card.querySelector('.activeOnly').checked = target.active_only;
      }
      const r = target.last_result;
      const brief = data.report_cards?.[target.source_alias];
      renderReport(card.querySelector('.shared-report'), brief, r);
      card.querySelector('.review-context').textContent = pairedReviewSummary(r, data.history || []);
      card.querySelector('.review-actions').hidden = !target.review_available || !target.credential_ready || Boolean(job || running);
      const presets = data.official_presets || [];
      const matched = plan.reference_state === 'reference_matched' && target.reference_preset && target.reference_model;
      card.querySelector('.match-hint').textContent = matched
        ? presetLabel(presets, target.reference_preset) + ' · ' + target.reference_model +
          (r?.paired_result?.valid_pairs || r?.exam?.submitted ? ' · 有本轮对照结果' : ' · 目录匹配，待生成验证')
        : referenceSummary(target, presets);
      const lifecycle = data.model_lifecycles?.[target.source_alias];
      const lifecycleHint = card.querySelector('.lifecycle-hint');
      lifecycleHint.textContent = lifecycleNotice(lifecycle?.reference || lifecycle?.relay);
      lifecycleHint.hidden = !lifecycleHint.textContent;
      card.querySelector('.plan-hint').textContent = '预计 ' + requestSummary(plan);
      const referenceButton = card.querySelector('.open-reference');
      referenceButton.hidden = official;
      if (!referenceButton.dataset.pending) referenceButton.textContent = target.reference_preset ? '管理官方参考' : '补充官方参考';
      const start = card.querySelector('.start-assessment');
      if (!start.dataset.pending) {
        start.disabled = Boolean(job || running);
        start.textContent = job || running ? label(job?.state || 'running') : '开始检测';
      }
      const examButton = card.querySelector('.start-exam');
      examButton.hidden = !target.exam_available;
      if (!examButton.dataset.pending) examButton.disabled = Boolean(job || running);
      const cancel = card.querySelector('.cancel-target');
      cancel.hidden = !job && !running;
      if (!cancel.dataset.pending) cancel.disabled = job?.state === 'cancelling';
      const feedback = card.querySelector('.start-feedback');
      if (job || running) {
        feedback.dataset.running = '1';
        if (job) feedback.dataset.jobId = job.job_id;
        feedback.hidden = false;
        feedback.textContent = running
          ? label(job?.state || 'running') + ' · ' + assessmentProgress(data.progress)
          : label(job.state) + ' · 可以取消';
      } else if (feedback.dataset.running || feedback.textContent.startsWith('已提交')) {
        const finishedJob = (data.jobs || []).find(item => item.job_id === feedback.dataset.jobId);
        delete feedback.dataset.running;
        delete feedback.dataset.jobId;
        if (finishedJob?.state === 'reference_unavailable') {
          feedback.textContent = referenceErrors[finishedJob.error_code] || '官方参考已失效，请重新匹配后再开始。';
        } else if (finishedJob?.mode === examMode && finishedJob.job_id !== r?.job_id) {
          feedback.textContent = `能力考试 · ${label(finishedJob.state)}`;
        } else {
          feedback.textContent = r?.mode === examMode || r?.failure_source ? brief?.headline || '本轮检测已中止。' : '本轮检测已结束，请查看下方结果。';
        }
      }
      card.querySelectorAll('[data-mode]').forEach(button => {
        button.disabled = !target.credential_ready;
        button.hidden = official && ['baseline','identity_audit'].includes(button.dataset.mode);
      });
      card.querySelector('.enabled').disabled=!target.credential_ready;
      card.querySelector('.credentialForm').elements.api_key.required=!target.credential_ready;
      card.querySelector('.credentialForm').elements.save_credentials.disabled=!data.vault_available;
      if(!target.credential_ready) card.querySelector('.credentialSettings').open=true;
    });
    renderTargetPicker(data);
    $('targetForm').elements.save_credentials.disabled=!data.vault_available;
    if(data.settings_status==='unavailable') $('settingsStatus').textContent='私人配置无法读取；已保留原文件并阻止覆盖，请先处理配置文件。';
    const p=data.progress || {};
    $('jobProgress').textContent=data.busy ? `${label(data.running_mode)} · ${assessmentProgress(p)}` : '当前没有运行中的检测';
    $('cancelCurrent').disabled=!data.busy;
    const recentJobs = (data.jobs || []).slice(-10).reverse();
    const jobSignature = JSON.stringify(recentJobs.map(job => [job, targetLabel(data, job)]));
    if ($('jobRows').dataset.signature !== jobSignature) {
      $('jobRows').dataset.signature = jobSignature;
      $('jobRows').replaceChildren();
      recentJobs.forEach(job=>{
      const row=document.createElement('p'); row.className='actions'; const text=document.createElement('span');
      text.textContent=`${targetLabel(data, job)} · ${job.model} · ${runLabel(job)} · ${label(job.state)}`; row.append(text);
      if(job.state==='queued') { const button=document.createElement('button');button.textContent='取消排队';button.addEventListener('click',()=>action('cancel',{job_id:job.job_id},'已取消排队任务。'));row.append(button); }
      $('jobRows').append(row);
      });
    }
    $('comparisonRows').replaceChildren();
    (data.comparisons || []).forEach(item=>{
      const row=document.createElement('tr'); cell(row,`${targetLabel(data, item)} / ${item.model}`);
      cell(row,`${item.suite_version} / ${item.protocol_id}`);cell(row,qualityText(item.last_result.dimensions.quality)+' · '+label(item.last_result.status));
      cell(row,label(item.trend.status)+(item.trend.accuracy_change!=null ? ` · ${(100*item.trend.accuracy_change).toFixed(1)} 个百分点` : ''));
      cell(row,label(item.last_result.evidence_level));$('comparisonRows').append(row);
    });
    $('supportRows').replaceChildren();
    (data.support || []).forEach(item=>{const row=document.createElement('tr');cell(row,item.model+' / '+item.model_family);
      ['can_connect','basic_evaluation','matched_reference','calibrated'].forEach(k=>cell(row,item[k] ? '是' : k==='calibrated' ? '尚未完成' : '否'));$('supportRows').append(row);});
    const providers = data.catalog && data.catalog.providers || [];
    const signature = JSON.stringify(data.catalog);
    if (signature !== catalogSignature) {
      catalogSignature = signature;
      const container = $('catalogRows'); container.replaceChildren();
      providers.forEach(provider => {
        const row = document.createElement('p'); row.className = 'actions';
        const text = document.createElement('span');
        const kind = {official_login:'官方登录配置', official_api:'官方直连 API', relay:'中转配置', unknown:'来源待确认'}[provider.source_kind] || '来源待确认';
        text.textContent = `${provider.source_alias} · ${kind} · ${provider.model || '模型未指定'}${provider.current_selected ? ' · 当前配置选中' : ''}`;
        row.append(text);
        if (provider.source_kind === 'relay' && provider.can_detect) {
          row.classList.add('provider-row');
          const nameInput = document.createElement('input'); nameInput.placeholder = '填写测试名称'; nameInput.maxLength = 60; nameInput.setAttribute('aria-label','导入后的测试名称');
          const model = document.createElement('select'); model.setAttribute('aria-label','导入模型'); setModels(model, data.catalog_models[provider.source_alias] || [],provider.model);
          const importWire = data.catalog_wires?.[provider.source_alias];
          const effort = reasoningSelect(data.catalog_reasoning[provider.source_alias],model.value,importWire); effort.setAttribute('aria-label','导入推理档位');
          model.addEventListener('change',()=>setReasoning(effort,effort.value,model.value,importWire));
          const remember = document.createElement('input'); remember.type = 'checkbox';
          const rememberLabel = document.createElement('label'); rememberLabel.className = 'checkbox';
          rememberLabel.append(remember, '存入系统凭据库，下次打开可直接检测');
          const refresh = document.createElement('button'); refresh.textContent = '读取模型列表';
          refresh.addEventListener('click', () => busy(refresh,async () => {
            const result = await action('models',{catalog_id:data.catalog.catalog_id,source_alias:provider.source_alias},'模型列表已读取。');
            if (result) setModels(model,result.models,model.value);
          }));
          const importTarget = async () => {
            if (!nameInput.value.trim() || !model.value) return message('请填写测试名称并从列表选择模型。',true);
            const saveCredentials = Boolean(data.vault_available && remember.checked);
            const result = await action('catalog_select', {source_alias:provider.source_alias, model:model.value,
              display_name:nameInput.value,reasoning_effort:effort.value,catalog_id:data.catalog.catalog_id,
              save_credentials:saveCredentials}, saveCredentials
              ? '目标已导入，Key 已存入系统凭据库。'
              : '目标已导入，本次运行可直接检测。');
            if (result) await showAddedTarget(result.source_alias);
          };
          const button = document.createElement('button'); button.textContent = '导入目标'; button.addEventListener('click', () => busy(button,importTarget));
          row.append(nameInput,model,effort,refresh);
          if (data.vault_available) row.append(rememberLabel);
          row.append(button);
        } else if (provider.source_kind === 'relay') {
          const note = document.createElement('span'); note.textContent = '缺少可直接使用的专用 Key，不读取官方登录凭据。'; row.append(note);
        }
        container.append(row);
      });
    }
    if (u.local_status === 'ok') $('localUsage').textContent = `观察到本地 ${formatCount(u.observed_local_tokens)} token、${formatCount(u.observed_local_responses)} 条逐响应记录。历史渠道归属未知，未并入中转账单。`;
    else if (u.local_status === 'unavailable') $('localUsage').textContent = '本地用量暂不可读，请检查所选目录。';
    renderHistory(data);
    document.querySelectorAll('.desktop-only').forEach(node => { node.hidden = !data.desktop; });
    document.querySelectorAll('.browser-only').forEach(node => { node.hidden = !!data.desktop; });
    if (data.desktop) $('notifications').textContent = desktopNotifications ? '关闭窗口提醒' : '开启窗口提醒';
    if (noticeId !== null && data.notification_id > noticeId) {
      if (data.desktop) post('desktop/notify', {}).catch(() => {});
      else if (typeof Notification !== 'undefined' && Notification.permission === 'granted')
        new Notification('中转模型检测出现异常线索', {body:'请在本地检测页面查看复测证据。异常不直接证明模型被替换。'});
    }
    noticeId = data.notification_id;
    if (failures.length) {
      const dialog = $('assessmentFailureDialog');
      const messages = $('assessmentFailureMessages');
      if (!dialog.open) messages.replaceChildren();
      failures.forEach(({record, report:brief}) => {
        const line = document.createElement('p');
        line.textContent = [brief.headline, ...(brief.diagnostics || []), brief.next_step].filter(Boolean).join('。');
        line.append(feedbackButton('反馈这个故障', record, runFailure(record)));
        messages.append(line);
      });
      if (!dialog.open) dialog.showModal();
    }
    renderDesktopUpdates(data);
  }
  function renderHistory(data) {
    const rows = $('historyRows'); rows.replaceChildren();
    $('anomalyRows').replaceChildren();
    const filter = $('historyFilter').value;
    selectedHistory = new Set(historySelection(data, selectedHistory, filter));
    const visibleIds = data.history.filter(row => historyMatches(row, filter) && row.record_id).map(row => row.record_id);
    const historyBusy = data.busy || (data.jobs || []).some(job => job.state === 'queued');
    $('historyCount').textContent = `共 ${formatCount(data.history_count ?? data.history.length)} 条历史，当前列表 ${visibleIds.length} 条`;
    $('deleteSelectedHistory').disabled = historyBusy || !selectedHistory.size;
    $('deleteSelectedHistory').textContent = `删除所选（${selectedHistory.size}）`;
    $('clearHistory').disabled = historyBusy || !(data.history_count ?? data.history.length);
    $('selectAllHistory').checked = visibleIds.length > 0 && selectedHistory.size === visibleIds.length;
    $('selectAllHistory').indeterminate = selectedHistory.size > 0 && selectedHistory.size < visibleIds.length;
    data.history.forEach((result, index) => {
      const entry = historyEntry(data, index);
      if (historyMatches(result, filter)) {
        if (entry?.report.comparison_boundary) {
          const boundary = document.createElement('tr'); boundary.className = 'history-boundary';
          const description = document.createElement('td'); description.colSpan = 8;
          description.textContent = entry.report.comparison_boundary;
          boundary.append(description); rows.append(boundary);
        }
        const row = document.createElement('tr');
        const pickCell = document.createElement('td');
        const pick = document.createElement('input'); pick.type = 'checkbox';
        pick.setAttribute('aria-label', '选择本条检测记录'); pick.disabled = !result.record_id || historyBusy;
        pick.checked = selectedHistory.has(result.record_id);
        pick.addEventListener('change', () => {
          if (pick.checked) selectedHistory.add(result.record_id); else selectedHistory.delete(result.record_id);
          renderHistory(state);
        });
        pickCell.append(pick); row.append(pickCell);
        cell(row, new Date(result.evaluated_at).toLocaleString()); cell(row, targetLabel(data, result) + ' / ' + result.model);
        cell(row, runLabel(result)); cell(row, identityLabel(result.identity_state));
        cell(row, result.mode === examMode ? entry?.report?.headline || '—' : result.capability_state ? label(result.capability_state) : '—');
        cell(row, label(result.status)); rows.append(row);
        if (entry) {
          const td = document.createElement('td');
          const open = document.createElement('button'); open.type = 'button'; open.textContent = '查看报告';
          open.addEventListener('click', () => openHistoryReport(entry)); td.append(open);
          const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '删除';
          remove.disabled = historyBusy || !result.record_id;
          remove.addEventListener('click', () => openHistoryDelete({record_ids:[result.record_id]}));
          td.append(remove); row.append(td);
        } else cell(row, '详情暂不可用');
      }
      if(result.detected_anomaly || result.status!=='ok' || result.network_failures || result.invalid_responses ||
        result.dimensions && result.dimensions.stability.status==='historical_decline_signal') {
        const item=document.createElement('li');
        const brief = entry?.report;
        const reason = brief?.diagnostics?.join('；') || brief?.headline || label(result.status);
        item.textContent=`${new Date(result.evaluated_at).toLocaleString()} · ${targetLabel(data, result)} · ${runLabel(result)} · ${reason}`;
        if (entry) {
          const open = document.createElement('button'); open.type = 'button'; open.textContent = '查看报告';
          open.addEventListener('click', () => openHistoryReport(entry)); item.append(open);
        }
        $('anomalyRows').append(item);
      }
    });
    if (!rows.children.length) {
      const row = document.createElement('tr');
      cell(row, filter === 'all' ? '暂无检测记录' : '这个类型暂无记录');
      row.firstChild.colSpan = 8;
      rows.append(row);
    }
  }
  $('historyFilter').addEventListener('change', () => { if (state) renderHistory(state); });
  $('selectAllHistory').addEventListener('change', event => {
    selectedHistory = new Set(event.target.checked ? state.history.filter(row => historyMatches(row, $('historyFilter').value)).map(row => row.record_id).filter(Boolean) : []);
    renderHistory(state);
  });
  function openHistoryDelete(scope) {
    if (state.busy || (state.jobs || []).some(job => job.state === 'queued')) {
      return message('有检测正在运行或排队，请等待完成或取消后再删除历史。', true);
    }
    historyDeleteScope = scope;
    const count = scope.all ? state.history_count ?? state.history.length : scope.record_ids.length;
    $('historyDeleteSummary').textContent = scope.all ? `将清空全部 ${count} 条检测记录，包含当前列表之外的历史。` : `将删除选中的 ${count} 条检测记录。`;
    $('historyDeleteFeedback').textContent = '';
    $('historyDeleteDialog').showModal();
  }
  $('deleteSelectedHistory').addEventListener('click', () => openHistoryDelete({record_ids:[...selectedHistory]}));
  $('clearHistory').addEventListener('click', () => openHistoryDelete({all:true}));
  $('cancelHistoryDelete').addEventListener('click', () => $('historyDeleteDialog').close());
  $('historyDeleteDialog').addEventListener('cancel', event => { if (historyDeleting) event.preventDefault(); });
  $('historyDeleteForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!historyDeleteScope) return;
    busy($('confirmHistoryDelete'), async () => {
      historyDeleting = true;
      $('cancelHistoryDelete').disabled = true;
      try {
        const removed = await post('history_delete', historyDeleteScope);
        deletionRefreshPending = true;
        selectedHistory.clear();
        $('historyDeleteDialog').close();
        $('historyReportDialog').close();
        render(pruneDeletedHistory(state, historyDeleteScope, removed.total_remaining), false);
        await refreshState();
        message(`已删除 ${removed.deleted_count} 条历史记录，剩余 ${removed.total_remaining} 条。`);
      } catch (error) {
        $('historyDeleteFeedback').textContent = error.message === 'history_busy'
          ? '有检测正在运行或排队，请等待完成或取消后重试。' : '历史删除未完成，原记录已保留，请重试。';
      } finally {
        historyDeleting = false;
        $('cancelHistoryDelete').disabled = false;
      }
    });
  });
  async function loadManual() {
    try {
      const response = await fetch('manual/content.json', {cache:'no-store'});
      if (!response.ok) throw new Error();
      const manual = await response.json();
      $('manualStatus').textContent = manual.intro;
      for (const chapter of manual.chapters) {
        const section = document.createElement('details'); section.id = 'manual-' + chapter.id;
        const title = document.createElement('summary'); title.textContent = chapter.title; section.append(title);
        const purpose = document.createElement('p'); purpose.textContent = chapter.purpose; section.append(purpose);
        const list = document.createElement('ol');
        for (const step of chapter.steps) { const line = document.createElement('li'); line.textContent = step; list.append(line); }
        section.append(list);
        const expected = document.createElement('p'); expected.className = 'manual-expected'; expected.textContent = '预期结果 · ' + chapter.expected; section.append(expected);
        const tip = document.createElement('p'); tip.className = 'muted'; tip.textContent = chapter.tip; section.append(tip);
        if (/^[a-z0-9-]+\.png$/.test(chapter.image)) {
          const figure = document.createElement('figure'), picture = document.createElement('img');
          picture.src = 'manual/' + chapter.image; picture.alt = chapter.title + '的合成界面截图'; picture.loading = 'lazy'; picture.width = 1280; picture.height = 900;
          const caption = document.createElement('figcaption'); caption.textContent = '合成示例 · ' + chapter.caption;
          figure.append(picture, caption); section.append(figure);
        }
        const link = document.createElement('a'); link.href = '#' + section.id; link.textContent = chapter.title;
        link.addEventListener('click', () => { section.open = true; }); $('manualContents').append(link);
        $('manualChapters').append(section);
      }
      if (location.hash.startsWith('#manual-')) document.getElementById(location.hash.slice(1))?.setAttribute('open', '');
    } catch (_) { $('manualStatus').textContent = '离线手册资源无法读取，请重新打开完整的桌面候选。'; }
  }
  function poll() {
    if (!pollRequest) {
      pollRequest = fetch('state', {cache:'no-store'}).then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      }).then(render).catch(() => {
        message('本机服务连接已断开。请确认启动窗口仍在运行。', true, 'local_service', 'network_error');
      }).finally(() => {
        pollRequest = null;
        clearTimeout(pollTimer);
        pollTimer = setTimeout(poll, state?.busy ? 400 : 2000);
      });
    }
    return pollRequest;
  }
  async function refreshState() {
    if (pollRequest) await pollRequest;
    await poll();
  }

  const desktopUpdateDialog = $('desktopUpdateDialog');
  const updatesShown = new Set();
  let manualUpdateCheck = false;
  let updateCommand = null;
  let displayedUpdateVersion = null;

  function renderDesktopUpdates(data) {
    const update = data?.desktop && data.desktop_updates;
    $('desktopUpdateSettings').hidden = !update;
    if (!update) return;
    const version = update.current_version ? '当前版本 v' + update.current_version : '当前版本未知';
    const labels = {
      checking:'正在检查…',
      current:'已是最新版本',
      available:'有可用更新',
      unavailable:'暂时无法检查更新，请稍后重试'
    };
    const status = [version, labels[update.status]].filter(Boolean).join(' · ');
    const statusField = $('desktopUpdateStatus');
    if (statusField.textContent !== status) statusField.textContent = status;
    if (updateCommand !== 'settings') $('desktopUpdateAutomatic').checked = update.automatic === true;
    $('desktopUpdateAutomatic').disabled = Boolean(updateCommand);
    $('desktopCheckUpdate').disabled = Boolean(updateCommand || update.status === 'checking');
    const offer = updateOffer(data, updatesShown,
      updateCommand || document.querySelector('dialog[open]'), manualUpdateCheck);
    if (offer) {
      displayedUpdateVersion = offer.version;
      $('desktopUpdateVersion').textContent = `${version} · 新版本 v${offer.version}，现在更新吗？`;
      $('desktopUpdateNotes').textContent = offer.notes || '此版本没有附加发布说明。';
      $('desktopUpdateFeedback').textContent = '';
      desktopUpdateDialog.showModal();
      updatesShown.add(offer.version);
      manualUpdateCheck = false;
    } else if (!updateCommand && ['current', 'unavailable'].includes(update.status)) {
      manualUpdateCheck = false;
    }
  }

  async function sendUpdateCommand(request) {
    if (updateCommand || !state?.desktop_updates) return;
    updateCommand = request.action;
    const download = request.action === 'download';
    const dialogFeedback = $('desktopUpdateFeedback');
    $('desktopUpdateDownload').disabled = $('desktopUpdateLater').disabled = download;
    if (download) dialogFeedback.textContent = '';
    renderDesktopUpdates(state);
    try {
      await post('desktop-updates', request);
      if (request.action === 'check') manualUpdateCheck = true;
      if (download) desktopUpdateDialog.close();
      await refreshState();
    } catch (_) {
      if (download) dialogFeedback.textContent = '无法打开这次更新的发布页，请稍后重新检查。';
      else message('更新设置或检查未完成，请稍后重试。', true);
    } finally {
      updateCommand = null;
      $('desktopUpdateDownload').disabled = $('desktopUpdateLater').disabled = false;
      renderDesktopUpdates(state);
    }
  }

  $('desktopCheckUpdate').addEventListener('click', () => sendUpdateCommand({action:'check'}));
  $('desktopUpdateAutomatic').addEventListener('change', event =>
    sendUpdateCommand({action:'settings',automatic:event.target.checked}));
  $('desktopUpdateLater').addEventListener('click', () => desktopUpdateDialog.close());
  $('desktopUpdateDownload').addEventListener('click', () =>
    sendUpdateCommand({action:'download',version:displayedUpdateVersion}));
  desktopUpdateDialog.addEventListener('cancel', event => {
    if (updateCommand === 'download') event.preventDefault();
  });

  const referenceDialog = $('referenceDialog'), referenceForm = $('referenceForm');
  const deleteDialog = $('deleteDialog'), confirmDelete = $('confirmDelete');
  function openReference(targetId) {
    const target = state.targets.find(item => item.target_id === targetId);
    if (!target) return message(referenceErrors.target_not_found, true);
    const presets = state.official_presets || [];
    if (!presets.length) return message('暂时无法读取官方供应商列表，请刷新后重试。', true);
    referenceTargetId = targetId;
    referenceForm.reset();
    const select = referenceForm.elements.preset_id;
    select.replaceChildren(new Option('请选择官方供应商', ''),
      ...presets.map(preset => new Option(preset.label, preset.id)));
    select.value = target.reference_preset || '';
    referenceForm.elements.save_credentials.disabled = !state.vault_available;
    referenceForm.elements.save_credentials.checked = Boolean(state.vault_available && target.reference_saved);
    $('referenceClaim').textContent = '中转声明的型号 ' + target.model;
    $('referenceFeedback').textContent = state.vault_available ? '' : '系统凭据库暂不可用，Key 可在本次运行中使用。';
    referenceDialog.showModal();
  }
  referenceForm.elements.preset_id.addEventListener('change', () => {
    referenceForm.elements.api_key.value = '';
    referenceForm.elements.save_credentials.checked = false;
    $('referenceFeedback').textContent = '';
  });
  $('cancelReference').addEventListener('click', () => referenceDialog.close());
  referenceDialog.addEventListener('close', () => {
    referenceForm.reset();
    referenceTargetId = null;
  });
  referenceDialog.addEventListener('cancel', event => {
    if ($('saveReference').dataset.pending) event.preventDefault();
  });
  referenceForm.addEventListener('submit', event => {
    event.preventDefault();
    const fields = referenceForm.elements, feedback = $('referenceFeedback');
    const request = {target_id:referenceTargetId, preset_id:fields.preset_id.value,
      api_key:fields.api_key.value, save_credentials:!fields.save_credentials.disabled && fields.save_credentials.checked};
    busy($('saveReference'), async () => {
      $('cancelReference').disabled = true;
      fields.preset_id.disabled = fields.api_key.disabled = fields.save_credentials.disabled = true;
      feedback.textContent = '正在匹配官方同型号…';
      try {
        const result = await post('official_reference', request);
        fields.api_key.value = '';
        referenceDialog.close();
        await refreshState();
        const provider = presetLabel(state.official_presets || [], request.preset_id);
        const pending = result.reference_state === 'reference_pending' ? '。Key 待首次检测验证。' : '。';
        message('已匹配 ' + provider + ' · ' + result.reference_model + pending);
      } catch (error) {
        feedback.textContent = referenceErrors[error.message] || errors[error.message] || '无法保存官方参考，请检查设置后重试。';
      } finally {
        $('cancelReference').disabled = false;
        fields.preset_id.disabled = fields.api_key.disabled = false;
        fields.save_credentials.disabled = !state.vault_available;
      }
    });
  });
  function openDelete(target, card) {
    card.querySelector('.target-menu').open = false;
    const status = card.querySelector('.target-action-status');
    if (runningTarget(target)) {
      status.textContent = '这个目标正在检测，请先点击「停止本轮检测」，等检测结束后再删除。';
      card.querySelector('.cancel-target').focus();
      return;
    }
    status.textContent = '';
    deleteTargetId = target.target_id;
    $('deleteTargetName').textContent = card.querySelector('.target-name').textContent;
    $('deleteFeedback').textContent = '';
    deleteDialog.showModal();
  }
  $('cancelDelete').addEventListener('click', () => deleteDialog.close());
  deleteDialog.addEventListener('close', () => {
    const target = state.targets.find(item => item.target_id === deleteTargetId);
    if (target) $('target-' + target.source_alias)?.querySelector('.target-menu summary').focus();
    deleteTargetId = null;
  });
  deleteDialog.addEventListener('cancel', event => {
    if (confirmDelete.dataset.pending) event.preventDefault();
  });
  $('deleteForm').addEventListener('submit', event => {
    event.preventDefault();
    busy(confirmDelete, async () => {
      const targetId = deleteTargetId;
      const feedback = $('deleteFeedback');
      $('cancelDelete').disabled = true;
      feedback.textContent = '正在清理目标配置和 Key…';
      try {
        await post('target_delete', {target_id:targetId});
        if (pollRequest) await pollRequest;
        render({...state, targets:state.targets.filter(target => target.target_id !== targetId)});
        deleteDialog.close();
        (selectedTargetId ? targetPicker : $('addTarget')).focus({preventScroll:true});
        message('检测目标已删除，历史报告和用量已保留。');
        await poll();
      } catch (error) {
        const deletionErrors = {
          target_running:'这个目标正在检测。请关闭此窗口并停止本轮检测，结束后再删除。',
          vault_unavailable:'无法清理已保存的 Key。请确认系统凭据库可用后重试。',
          profiles_unavailable:'无法保存私人配置。请检查本机配置是否可写后重试。',
          target_delete_rollback_failed:'目标配置未删除，已保存 Key 无法恢复。请确认系统凭据库及配置可用后重试。',
          unknown_target:'检测目标已移除，请关闭窗口后刷新列表。'
        };
        feedback.textContent = deletionErrors[error.message] || errors[error.message] || '删除未完成，请稍后重试。';
      } finally {
        $('cancelDelete').disabled = false;
      }
    });
  });
  document.addEventListener('click', event => {
    document.querySelectorAll('.target-menu[open]').forEach(menu => {
      if (!menu.contains(event.target)) menu.open = false;
    });
  });
  $('targetForm').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget, data = Object.fromEntries(new FormData(form));
    if (form.elements.reasoning_effort.selectedOptions[0]?.disabled)
      return message('当前型号或协议未核实此推理档位，请手动重新选择；设置不会自动降档。',true);
    data.reasoning_effort = form.elements.reasoning_effort.value;
    data.max_output_tokens = Number(data.max_output_tokens); data.temperature = data.temperature === '' ? null : Number(data.temperature);
    data.stream = form.elements.stream.checked;
    data.save_credentials=form.elements.save_credentials.checked;
    data.models = Array.from(form.elements.model.options).map(option=>option.value).filter(Boolean);
    const result = await action('configure', data, '已添加目标，检测保持关闭。');
    if (result) {
      ['base_url','api_key'].forEach(name => { form.elements[name].value = ''; });
      await showAddedTarget(result.source_alias);
    }
  });
  const targetFields=$('targetForm').elements;
  function refreshFormEfforts() { setReasoning(targetFields.reasoning_effort,targetFields.reasoning_effort.value,targetFields.model.value,targetFields.wire_api.value); }
  ['model','wire_api'].forEach(name=>targetFields[name].addEventListener('change',refreshFormEfforts));
  $('budgetForm').addEventListener('submit', event => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    action('budget', {request_limit:Number(data.request_limit), token_limit:Number(data.token_limit)}, '每日预算已更新。');
  });
  $('observeForm').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget;
    if (await action('observe', {home:form.elements.home.value}, '只读观察已启动，原始数据不外发。')) form.reset();
  });
  $('catalogForm').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget;
    if (await action('catalog', Object.fromEntries(new FormData(form)), '已只读识别供应商目录，尚未发起检测。')) form.elements.path.value = '';
  });
  const readCatalog = (button,auto) => busy(button,async () => {
    $('catalogStatus').textContent = auto ? '正在查找并只读加载配置…' : '正在打开文件选择窗口，请选择配置或取消…';
    const result = await action('desktop/catalog',{source:$('catalogForm').elements.source.value,auto},'供应商目录已读取，请在下方选择模型、填写名称后导入或测试。');
    // Only copy the status text. The feedback control stays on the notice.
    $('catalogStatus').textContent = $('message').firstChild?.textContent || '';
    return result;
  });
  $('chooseCatalog').addEventListener('click', event => readCatalog(event.currentTarget,false));
  $('autoCatalog').addEventListener('click', event => readCatalog(event.currentTarget,true));
  $('readModels').addEventListener('click', event => busy(event.currentTarget,async () => {
    const form = $('targetForm');
    const result = await action('models',{base_url:form.elements.base_url.value,api_key:form.elements.api_key.value,wire_api:form.elements.wire_api.value},'模型列表已读取，请从列表选择模型。');
    if (result) { setModels(form.elements.model,result.models,form.elements.model.value); refreshFormEfforts(); }
  }));
  ['base_url','api_key','wire_api'].forEach(name => $('targetForm').elements[name].addEventListener('input', () => {
    setModels($('targetForm').elements.model,[],'','先读取中转模型列表');
  }));
  $('chooseHome').addEventListener('click', () => action('desktop/observe', {}, '选择已处理；只读观察不外传原始数据，取消选择保持现状。'));
  let estimateSequence=0, approvedEstimate=null, auditSubmitting=false, blockedReviewBudget=null;
  const examDialog = $('examDialog'), examSamples = $('examSamples'), examComparison = $('examComparison');
  const examBudget = $('examBudgetFields'), examConfirm = $('confirmExam'), examRetry = $('retryExamEstimate');
  let examTarget = null, examApproval = null, examSequence = 0, examWorking = false;
  function openExam(target) {
    examTarget = target;
    examSamples.value = '120';
    const matched = Boolean(target.assessment_plan?.matched_reference);
    examComparison.options[1].disabled = !matched;
    examComparison.value = matched ? 'paired' : 'relay_only';
    $('examSettings').textContent = '';
    examDialog.showModal();
    estimateExam();
  }
  function examInputs() {
    return {source_alias:examTarget.source_alias, mode:examMode, samples:Number(examSamples.value), comparison:examComparison.value};
  }
  function setExamWorking(working) {
    examWorking = working;
    examSamples.disabled = examComparison.disabled = $('cancelExam').disabled = examRetry.disabled = working;
    examBudget.disabled = working || examBudget.hidden;
    examConfirm.disabled = working || !examApproval;
  }
  async function estimateExam() {
    if (!examTarget || !examDialog.open || examWorking) return;
    const sequence = ++examSequence;
    const input = examInputs();
    examApproval = null;
    examConfirm.disabled = true;
    examBudget.hidden = examBudget.disabled = examRetry.hidden = true;
    $('examSettings').textContent = '';
    $('examEstimate').textContent = '正在估算整场考试的请求和预算…';
    try {
      const plan = await post('estimate', input);
      if (sequence !== examSequence || !examDialog.open) return;
      const view = examEstimateView(plan, state.budget);
      if (Number.isSafeInteger(plan.required_requests)) {
        $('examSettings').textContent = view.settings;
        $('examEstimate').textContent = view.cost;
      } else $('examEstimate').textContent = '';
      if (view.budget) {
        $('examBudgetShortfall').textContent = view.shortfall;
        $('examRequestLimit').value = view.budget.requests;
        $('examTokenLimit').value = view.budget.tokens;
        examBudget.hidden = examBudget.disabled = false;
      } else if (!view.planId) {
        const hint = plan.status === 'reference_required' ? '当前无法匹配官方参考，请检查参考设置，或选择只考中转。' : errors[plan.status];
        const summary = $('examEstimate').textContent;
        showFailure($('examEstimate'), summary + ' ' + (hint || '当前无法生成考试计划，请重新估算。'), 'exam_setup', plan.status);
        examRetry.hidden = false;
      } else {
        examApproval = {input, planId:view.planId};
        examConfirm.disabled = false;
      }
    } catch (error) {
      if (sequence !== examSequence || !examDialog.open) return;
      showFailure($('examEstimate'), errors[error.message] || '无法估算考试，请确认本机服务后重试。', 'exam_setup', error.message);
      examRetry.hidden = false;
    }
  }
  examSamples.addEventListener('change', estimateExam);
  examComparison.addEventListener('change', estimateExam);
  examRetry.addEventListener('click', estimateExam);
  $('cancelExam').addEventListener('click', () => examDialog.close());
  examDialog.addEventListener('cancel', event => { if (examWorking) event.preventDefault(); });
  examDialog.addEventListener('close', () => {
    examSequence++;
    examTarget = examApproval = null;
  });
  $('applyExamBudget').addEventListener('click', async () => {
    if (examWorking || examBudget.hidden) return;
    const requests = $('examRequestLimit'), tokens = $('examTokenLimit');
    if (!requests.reportValidity() || !tokens.reportValidity()) return;
    setExamWorking(true);
    try {
      await post('budget', {request_limit:Number(requests.value), token_limit:Number(tokens.value)});
      await refreshState();
    } catch (error) {
      $('examBudgetShortfall').textContent = errors[error.message] || '预算更新未完成，请检查输入后重试。';
      return;
    } finally {
      setExamWorking(false);
    }
    await estimateExam();
  });
  $('examForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!examTarget || !examApproval || examWorking) return;
    const {input, planId} = examApproval;
    const current = examInputs();
    if (current.samples !== input.samples || current.comparison !== input.comparison) return;
    setExamWorking(true);
    try {
      const {job_id:jobId} = await post('run', {...input, exam_plan_id:planId});
      const feedback = $('target-' + input.source_alias)?.querySelector('.start-feedback');
      if (feedback) {
        feedback.hidden = false;
        feedback.dataset.jobId = jobId;
        feedback.textContent = '已提交能力考试，可在任务队列查看进度。';
      }
      examDialog.close();
      message('已提交能力考试，可在任务队列查看进度。');
      await refreshState();
    } catch (error) {
      showFailure($('examEstimate'), errors[error.message] || '考试提交未完成，请重新估算。', 'exam_setup', error.message);
      examRetry.hidden = false;
    } finally {
      examApproval = null;
      setExamWorking(false);
    }
  });
  function openAudit(alias, mode, reviewOf=null) {
    audit = {source_alias:alias, mode};
    if (reviewOf) audit.review_of = reviewOf;
    $('reviewExtendedField').hidden = !(reviewOf && state?.extended_review_outputs?.[alias]);
    $('reviewExtendedLimit').checked = false;
    $('auditTitle').textContent = reviewOf ? '用新题复核' : names[mode];
    $('auditDescription').textContent = reviewOf ? '初筛观察到中转答对数较少。复核将重新生成一批题，由中转和当前官方参考各作答一次。'
      : {assessment:'增加题目数量；匹配的官方参考会自动参加同题对照。',context:'按提示字符长度测试多跳检索。',reasoning:'同一批题比较 low / high 档位。',baseline:'登记实验指纹，7 天后不再自动比较。',identity_audit:'交错采集官方与中转响应，比较行为分布。'}[mode];
    $('auditSampleLabel').textContent = reviewOf ? '新题配对数（至少 40 对）' : '每类样本数 / 配对数';
    $('auditSamples').min = reviewOf ? '40' : '1';
    $('auditSamples').value = {assessment:40,context:3,reasoning:5,baseline:12,identity_audit:50}[mode];
    $('inputPrice').closest('details').hidden = mode === 'assessment';
    $('confirmAudit').textContent = reviewOf ? '确认并加入复核' : '加入检测队列';
    $('auditDialog').showModal();
    updateEstimate();
  }
  async function updateEstimate() {
    if (!audit || auditSubmitting) return;
    const sequence=++estimateSequence;
    const n = Number($('auditSamples').value);
    approvedEstimate=null;
    blockedReviewBudget=null;
    $('confirmAudit').disabled=true;
    $('retryEstimate').hidden=true;
    $('reviewBudgetShortcut').hidden=true;
    if (!$('auditSamples').checkValidity()) {
      $('auditEstimate').textContent='请输入 '+$('auditSamples').min+' 到 200 的整数。';
      return;
    }
    $('auditEstimate').textContent='正在本机估算预算…';
    const prices={};
    [['inputPrice','input_price'],['outputPrice','output_price'],['referenceInputPrice','reference_input_price'],['referenceOutputPrice','reference_output_price']].forEach(([id,key])=>{if($(id).value!=='')prices[key]=Number($(id).value);});
    try {
      const limit = $('reviewExtendedLimit').checked ? 32768 : null;
      const result=await post('estimate',{...audit,samples:n,prices,review_output_limit:limit}); if(sequence!==estimateSequence) return;
      const status = audit.review_of && result.status === 'budget_exhausted' ? '当前每日预算不足以复核。' : errors[result.status];
      $('auditEstimate').textContent=`${result.max_retry_requests ? '基础' : '最多'} ${requestSummary(result)} · 预留估算 ${formatCount(result.estimated_tokens)} token · 费用 ${result.estimated_cost==null ? '未知' : '$'+result.estimated_cost.toFixed(4)}。`+(status ? ' ' + status : '');
      if (audit.review_of) {
        $('auditEstimate').textContent += ` 双方每请求上限：中转 ${formatCount(result.max_output_tokens)}，官方 ${formatCount(result.reference_max_output_tokens)} token。重试由剩余预算限制。`;
      }
      if (audit.review_of && !result.matched_reference) {
        $('auditEstimate').textContent = '同型号官方参考当前不可用。请先恢复对照条件。';
        return;
      }
      if (audit.review_of && result.status === 'budget_exhausted') {
        const budget = state.budget;
        const requestLimit = budget.requests + (budget.held_requests || 0) + result.required_requests;
        const tokenLimit = budget.estimated_tokens + (budget.held_tokens || 0) + result.estimated_tokens;
        blockedReviewBudget = {
          requestLimit,
          text: `含已用及预留预算，预计每日上限需至少 ${formatCount(requestLimit)} 次请求、${formatCount(tokenLimit)} token。`
        };
        $('auditEstimate').textContent += ' ' + blockedReviewBudget.text;
        $('reviewBudgetShortcut').hidden=false;
      }
      if (result.status === 'ok' && (!audit.review_of || result.review_plan_id)) {
        approvedEstimate = {samples:n, requests:result.required_requests, reviewPlanId:result.review_plan_id, limit};
      }
      $('confirmAudit').disabled=!approvedEstimate;
    } catch (error) {
      if(sequence===estimateSequence) {
        $('auditEstimate').textContent=errors[error.message] || '无法估算，请检查样本数和目标状态。';
        $('retryEstimate').hidden=false;
      }
    }
  }
  $('auditSamples').addEventListener('input', updateEstimate);
  $('reviewExtendedLimit').addEventListener('change', updateEstimate);
  $('retryEstimate').addEventListener('click', updateEstimate);
  $('reviewBudgetShortcut').addEventListener('click', () => {
    if (!blockedReviewBudget) return;
    const {requestLimit, text} = blockedReviewBudget;
    const current = state.budget;
    const fields = $('budgetForm').elements;
    fields.request_limit.value = current.request_limit;
    fields.token_limit.value = current.token_limit;
    $('auditDialog').close();
    (requestLimit > current.request_limit ? fields.request_limit : fields.token_limit).focus();
    message(text + ' 更新后可从检测卡重新打开复核。');
  });
  ['inputPrice','outputPrice','referenceInputPrice','referenceOutputPrice'].forEach(id=>$(id).addEventListener('input',updateEstimate));
  $('cancelCurrent').addEventListener('click',()=>action('cancel',{},'已请求停止；已发出的请求会继续计入用量。'));
  $('auditDialog').addEventListener('cancel', event => { if (auditSubmitting) event.preventDefault(); });
  $('auditDialog').addEventListener('close', () => {
    estimateSequence++;
    audit=null;
    approvedEstimate=null;
    blockedReviewBudget=null;
  });
  $('auditForm').addEventListener('submit', async event => {
    if (!event.submitter || event.submitter.value !== 'start') return;
    event.preventDefault();
    const n = Number($('auditSamples').value);
    if (auditSubmitting || !audit || !approvedEstimate || n !== approvedEstimate.samples) return;
    if (($('reviewExtendedLimit').checked ? 32768 : null) !== approvedEstimate.limit) return;
    const request = {...audit, samples:n};
    if (audit.mode === 'assessment') request.expected_requests = approvedEstimate.requests;
    if (audit.review_of) request.review_plan_id = approvedEstimate.reviewPlanId;
    auditSubmitting = true;
    $('confirmAudit').disabled = $('cancelAudit').disabled = true;
    $('auditSamples').disabled = true;
    $('reviewExtendedLimit').disabled = true;
    try {
      await post('run', request);
      $('auditDialog').close();
      message(request.review_of ? '已提交新题复核，请在检测卡查看进度。' : '已提交检查，请在结果区查看进度。');
      await refreshState();
    } catch (error) {
      approvedEstimate=null;
      $('auditEstimate').textContent=errors[error.message] || '提交未完成，请确认目标状态后重试。';
      $('retryEstimate').hidden=error.message==='assessment_changed' && Boolean(request.review_of);
    } finally {
      auditSubmitting = false;
      $('cancelAudit').disabled = false;
      $('auditSamples').disabled = false;
      $('reviewExtendedLimit').disabled = false;
    }
  });
  $('notifications').addEventListener('click', async () => {
    if (state && state.desktop) {
      const enabled = !desktopNotifications;
      if (await action('desktop/notifications', {enabled}, enabled ? '窗口提醒已开启，出现新异常时闪烁任务栏；关闭应用后停止。' : '窗口提醒已关闭。')) desktopNotifications = enabled;
      return;
    }
    if (typeof Notification === 'undefined') return message('当前浏览器不支持桌面通知。', true);
    const permission = await Notification.requestPermission();
    message(permission === 'granted' ? '桌面提醒已开启，需要保持页面打开。' : '未开启桌面通知，仍可在页面查看结果。');
  });
  $('export').addEventListener('click', async () => {
    if (!state) return;
    const format=$('exportFormat').value;
    if (state.desktop) return action('desktop/export', {format}, '匿名报告已写入专用输出目录，已打开文件夹。');
    let blob;
    try {
      if(format==='html') {const response=await fetch('report',{cache:'no-store'});if(!response.ok) throw new Error();blob=await response.blob();}
      else blob=new Blob([JSON.stringify(exportSnapshot(state), null, 2)], {type:'application/json'});
    } catch (_) {return message('导出未完成，请检查本机服务。',true);}
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'relay-assessment.'+format; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  loadManual();
  poll();
}());
