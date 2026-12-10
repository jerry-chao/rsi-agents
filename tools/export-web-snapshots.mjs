// Generate committed Artifact Snapshots for the static learning interface.
// Run explicitly: node tools/export-web-snapshots.mjs
// All business data in snapshots is synthetic; nondeterministic fields are
// normalized before anything is written into the repository.

import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DATA = join(ROOT, 'web', 'data');
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const TEMP_RE = /\/tmp\/rsi-[A-Za-z0-9-]+/g;
const ISO_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g;
const DURATION_RE = /duration_ms\s+\d+(?:\.\d+)?ms/g;
const DROP_KEYS = new Set(['created_at', 'handoff_id']);

function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !DROP_KEYS.has(key))
      .map(([key, item]) => [key, normalize(item)]));
  }
  if (typeof value === 'number') {
    return /\d{12,}/.test(String(value)) ? Number(value.toFixed(6)) : value;
  }
  if (typeof value !== 'string') return value;
  return value.replace(UUID_RE, '<uuid>').replace(TEMP_RE, '<tmp>')
    .replace(ISO_RE, '<time>').replace(DURATION_RE, 'duration_ms <duration>');
}

const run = (args) => execFileSync(process.execPath, args, {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
});
const runJson = (args) => JSON.parse(run(args));

const checkpoints = {
  s1: [
    { prompt: 'H0 为什么不是“什么都没做”？', answer: '它已经执行固定门槛：缺收款人/金额 reject、主体未知 review、未接入主体 reject。' },
    { prompt: '地点或主体未知时，为什么不能直接判 reject？', answer: '未知表示事实不足，要 review 并向申请人确认，不等于业务上不符合。' },
  ],
  s2: [
    { prompt: '一条反馈为什么不能晋级？', answer: 'refine 要求至少两条不同付款单的一致人工反馈，避免从单例归纳规则。' },
    { prompt: '规则为什么只能把 accept 降为 review？', answer: '这样学习面有界，不能自动篡改金额、收款人、主体或审批结论。' },
  ],
  s3: [
    { prompt: '“不要求驻场”这类反例在付款实验里对应什么？', answer: '公司间代付：主数据里的公司字段是收款方公司，不是付款方；一刀切会误伤合法付款。' },
    { prompt: '留出集为什么不能给 refiner 看？', answer: '它只用于冻结版本的最终配对比较，防止按测试结果反向调候选。' },
  ],
  s4: [
    { prompt: '回滚删除 H2 了吗？', answer: '没有；只把活动指针切回 H1，H2 与历史证据仍可单独评估或重新激活。' },
    { prompt: '回滚后的行为变化说明了什么？', answer: '说明版本指针确实控制当前策略，而不是只改了文档里的标签。' },
  ],
  s5: [
    { prompt: '适配器归纳为什么不能只靠表头文字？', answer: '同一家族的新导出会改标题行和表头名；真实起点由可成功变换的数据行定位。' },
    { prompt: '列映射错了为什么必须失败？', answer: '余额链、合计和剔除口径是硬门槛；猜一个近似映射会把错误金额带进付款单。' },
  ],
  s6: [
    { prompt: 'P1 的夹具保留了什么真实信息？', answer: '只保留列数、列序、表头行、日期编码和借贷分列等版式结构。' },
    { prompt: 'extract 对账通过是否等于业务正确？', answer: '不等于；它只验证脱敏后的解析契约与冻结记录一致，不接真实主数据和审批。' },
  ],
  s7: [
    { prompt: 'Clarification Gate 在 handoff 前做什么？', answer: '先向申请人提出结构化澄清；只有一轮澄清后仍失败才生成交接包。' },
    { prompt: '哪些内容禁止进入 HandoffPackage？', answer: '原始工作簿、真实 sheet 名、收款人/账号、身份标识、本地路径和原始错误文本。' },
  ],
  s8: [
    { prompt: 'triage 的 0.7 阈值什么时候固定？', answer: '在看评测结果之前固定；它和 trigger 白名单、escalate 一起构成失败关闭门槛。' },
    { prompt: 'demo 中的 improvement candidate 会被部署吗？', answer: '不会；written_to 为 null，需要人工审查，评测标记为 demo_only，回滚只是丢弃候选。' },
  ],
  a1: [{ prompt: '评分器为什么要先测正反例？', answer: '先确认判分本身可靠，再拿它评价 agent，否则错误答案可能被错误评分器放过。' }],
  a2: [{ prompt: 'H0 的逐题记录为什么要区分失败类型？', answer: '内容错判、超时、结构异常对应不同修复路径，混成一个分数会丢掉诊断信息。' }],
  a3: [{ prompt: '反馈组和对照组为什么要同调用数？', answer: '否则无法分清收益来自反馈本身，还是来自多调用一次模型。' }],
  a4: [{ prompt: '为什么“筛选 + 子调用”不一定优于直接输入？', answer: '切片边界可能漏掉根因；收益可能来自筛选而非递归，必须分别对照。' }],
  a5: [{ prompt: 'refiner 为什么不能自己批准候选？', answer: '提案、选择和晋级是分开的，避免优化器自我确认造成不可追溯的漂移。' }],
  a6: [{ prompt: '为什么 H1 冻结组也要参加盲测？', answer: '用来衡量继续迭代是否有额外收益，而不是只看 H2 的绝对分数。' }],
  a7: [{ prompt: 'Prime Agent 外部 /refine 的结果在此状态是什么？', answer: '未实跑；只有版本核对和补测步骤，不能把计划当成已验证结论。' }],
  a8: [{ prompt: '2×2 消融回答什么问题？', answer: '分开观察上下文机制和策略演化的独立贡献，并报告成本与未证明项。' }],
};

async function main() {
  await mkdir(DATA, { recursive: true });

  const demo = runJson(['cli.mjs', 'demo']);
  const format = runJson(['cli.mjs', 'format-demo']);
  const handoff = runJson(['cli.mjs', 'handoff-demo']);

  const work = await mkdtemp(join(tmpdir(), 'rsi-web-'));
  let p1;
  try {
    p1 = runJson(['cli.mjs', 'p1-demo']);
  } finally {
    // p1-demo cleans nothing; this temporary directory is separate and is
    // removed here so no generated workbook is left behind by the exporter.
    await rm(work, { recursive: true, force: true });
  }

  const w1 = runJson(['lab/week1.mjs']);
  const w2 = runJson(['lab/week2.mjs']);
  const w1Test = run(['--test', 'lab/verifier.test.mjs']);
  const statePath = join(work, 'rsi-state.json');
  await mkdir(work, { recursive: true });
  const init = runJson(['lab/week3.mjs', 'init', statePath]);
  const rounds = [
    runJson(['lab/week3.mjs', 'round', statePath, '1', 'accept']),
    runJson(['lab/week3.mjs', 'round', statePath, '2', 'accept']),
    runJson(['lab/week3.mjs', 'round', statePath, '3', 'reject']),
  ];
  const w4 = runJson(['lab/week4.mjs', statePath]);
  const shown = runJson(['lab/week3.mjs', 'show', statePath, 'H2']);
  const rollback = runJson(['lab/week3.mjs', 'rollback', statePath, 'H1']);
  await rm(work, { recursive: true, force: true });

  const mainSteps = [
    ['s1', 'node cli.mjs demo', ['step', 'fixed_gate', 'state'], demo, 'H0 已经包含固定主体、字段和内容键门槛。'],
    ['s2', 'node cli.mjs demo', ['feedback', 'candidate', 'selection'], demo, '反馈提案只看 dev；晋级只看 choice 集合。'],
    ['s3', 'node cli.mjs demo', ['regression', 'blind_eval', 'holdout'], demo, '坏候选因逐题回归被拒绝；冻结版本在留出集上配对比较。'],
    ['s4', 'node cli.mjs demo', ['rollback', 'audit'], demo, '回滚只改活动版本，不删除历史证据。'],
    ['s5', 'node cli.mjs format-demo', ['adapter', 'balance_chain', 'hard_gate'], format, '新格式的列映射由验证器决定能否晋级。'],
    ['s6', 'node cli.mjs p1-demo', ['desensitization', 'extract', 'replay'], p1, '真实版式脱敏后由 extract 解析，结果与冻结契约对账。'],
    ['s7', 'node cli.mjs handoff-demo', ['clarification_gate', 'redaction', 'handoff_trigger'], handoff, '先澄清，再脱敏，只传白名单失败。'],
    ['s8', 'node cli.mjs handoff-demo', ['triage', 'handoff_package', 'improvement_candidate'], handoff, '0.7 门槛后产生候选；候选不是 patch，也不部署。'],
  ];

  const advancedSteps = [
    ['a1', 'node --test lab/verifier.test.mjs', ['verifier'], { tests: w1Test }, '先证明评分器能识别错判和串证据。'],
    ['a2', 'node lab/week1.mjs', ['h0', 'trace', 'error_class'], w1, '默认 deterministic-mock；真实模型端点可选。'],
    ['a3', 'node lab/week2.mjs', ['feedback', 'retry', 'control'], w2, '反馈救回数与同调用数对照并列报告。'],
    ['a4', 'node lab/week2.mjs', ['context_filter', 'child_call', 'ablation'], w2, 'direct / filter / child 三组作最小 RLM 对照。'],
    ['a5', 'node lab/week3.mjs round ...', ['refiner', 'version', 'promotion'], { init, rounds }, '提案需两条以上失败轨迹；选择集不能自行批准。'],
    ['a6', 'node lab/week4.mjs <reviewed-state>', ['holdout', 'paired_eval', 'learning_cost'], w4, 'H0 / 冻结 H1 / 继续迭代 H2 在留出集中配对比较。'],
    ['a7', '未执行：见 lab/prime-agent.md', ['prime_agent', 'scope', 'not_run'], { status: 'not_run', reason: '本机未配置可用模型端点；外部 /refine 未实跑' }, '只有机制映射与补测步骤，不是已验证结果。'],
    ['a8', 'node lab/week4.mjs <reviewed-state>', ['ablation', 'cost', 'limitations'], { comparisons: w4.comparisons, learning: w4.learning, shown, rollback }, '报告各分层、成本与“没有证明什么”。'],
  ];

  const build = (stepId, track, title, command, concepts, output, summary) => ({
    schema_version: '1.0',
    step_id: stepId,
    track,
    title,
    command,
    input_summary: summary,
    output: normalize(output),
    concepts,
    checkpoints: checkpoints[stepId],
    source_files: command.includes('cli.mjs') ? ['cli.mjs'] : ['lab/'],
  });

  const mainTitles = [
    '基线：固定门槛', '反馈到晋级', '拒绝与盲测', '回滚与审计',
    '新格式适配器', '脱敏离线 replay', '澄清与脱敏交接', 'triage 到改进候选',
  ];
  const advancedTitles = [
    '评分器与正反例', '冻结 H0 与轨迹', '反馈重试与对照', '上下文消融',
    '版本化 refiner', '两代带对照演化', 'Prime Agent 补测（未实跑）', '留出与消融报告',
  ];

  const snapshots = {};
  mainSteps.forEach(([id, command, concepts, output, summary], i) => {
    snapshots[id] = build(id, 'main', mainTitles[i], command, concepts, output, summary);
  });
  advancedSteps.forEach(([id, command, concepts, output, summary], i) => {
    snapshots[id] = build(id, 'advanced', advancedTitles[i], command, concepts, output, summary);
  });

  const manifest = {
    schema_version: '1.0',
    title: 'RSI 分步学习',
    tracks: [
      {
        id: 'main',
        title: '主线：完整闭环',
        summary: '八步走完规则学习、格式适配、脱敏 replay 与双 agent 交接；每一步都有已跑通的 artifact snapshot。',
        steps: mainSteps.map(([id], i) => ({ id, title: mainTitles[i], status: 'implemented' })),
      },
      {
        id: 'advanced',
        title: '进阶：四周八步',
        summary: 'lab/ 的独立练习；mock 结果不代表外部有效性，Prime Agent 外部实验尚未实跑。',
        steps: advancedSteps.map(([id], i) => ({
          id, title: advancedTitles[i], status: id === 'a7' ? 'not_run' : 'implemented_mock',
        })),
      },
    ],
  };

  await Promise.all(Object.entries(snapshots).map(([id, snapshot]) =>
    writeFile(join(DATA, `${id}.json`), `${JSON.stringify(snapshot, null, 2)}\n`)));
  await writeFile(join(DATA, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeFile(join(DATA, 'data.js'),
    `window.RSI_WEB_DATA = ${JSON.stringify({ manifest, snapshots })};\n`);
  process.stdout.write(`${JSON.stringify({ ok: true, snapshots: Object.keys(snapshots).length, data: 'web/data' }, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
