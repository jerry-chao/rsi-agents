# Agent 与 RSI 评测实战：选用例、写评分器、验证改进

**先为一个真实任务写可复跑的验收，再选 benchmark 或评测平台。** 评普通 agent，问「同样的任务能否稳定做对」；评 RSI（递归自我改进），还要问「学习后的版本在没见过的题上是否比原版更好、第二轮是否值得」。本指南可独立使用；末尾有一个不需要模型、Docker 或 API Key 的评分器练习。

在[本仓库的付款 intake 案例](../README.md)里，`feedback-*.json` 用来提案，`selection-*.json` 用来决定是否晋级，`test.json` 用来比较冻结的 H0、H1、H2。选择集不仅要覆盖该修正的错例，也要覆盖容易误伤的反例，例如「公司间代付」。仓库自带的合成题是公开教学夹具，不是独立盲测；正式验证要在看候选结果之前另留一批付款单，并按付款主体、表模板或申请人家族隔开近重复样本。

## 1. 先确定在比什么

| 要回答的问题 | 比较对象 | 必须保持一致 |
|---|---|---|
| 换模型值不值？ | 同一 agent 上模型 A/B | harness、工具、输入、环境、预算契约；记录各端点实际采样设置和限制。 |
| 换 agent / harness 值不值？ | 两个任务执行器 A/B | 同一个目标模型（能固定时）、任务、初始状态、外部权限和预算上限；两边可用各自的工具编排，那正是被测差异。不能对齐模型时，只能宣称两套组合的差异。 |
| 新提示、技能或工具有没有效？ | 同一 agent 的旧版 vs 新版 | 除待测变更外保持一致；不要同时换模型、提示和工具后归因给其中之一。 |
| RSI 学到了可复用规则吗？ | 冻结的 H0 vs 学习后的版本 | 同一盲测、相同执行预算、从新会话加载指定产物；另计学习成本。 |
| 多轮迭代或新的优化器是否更好？ | H1 冻结版 vs 继续迭代版；或旧优化器 vs 新优化器各自从相同 H0 起跑 | 用 H1 对照测「继续投入是否有收益」；再加同反馈、近似等预算的一次性归纳对照，才更能区分迭代与额外信息/计算。比较优化器要固定学习任务、反馈和学习预算。 |

这里的 **agent harness** 是执行任务的一方；**eval runner** 是固定题集、拉起隔离环境、收集产物并调用评分器的一方。框架（如 Harbor）不等于 benchmark（如 Terminal-Bench），分数也不来自 agent 自报的「成功」。

## 2. 业界常用怎么判分

[Anthropic 的 agent 评测指南](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)和 [OpenAI 的评测指南](https://developers.openai.com/api/docs/guides/evaluation-best-practices)都强调：先定义成功、建立代表性样本、优先自动化、用人工反馈校准。以下方法可以叠加，不是互斥选项。

| 方法 | 最适合测 | 示例 | 常见误用 |
|---|---|---|---|
| **确定性结果校验** | JSON、补丁、数据计算、文件产物 | 校验根因标签与证据；在干净 checkout 跑隐藏测试；用断言核对表格公式和数值。 | 用全文字符串匹配或参考 diff 拒绝等价解；只检查文件存在不检查内容。 |
| **模拟环境 + 最终状态核验** | 多轮工具、客服、审批、数据库写入 | 每题从同一初始 fixture 启动，校验预期记录变化与其他记录未被改动；聊天里说「已完成」不算。 | 只看回复或只看目标字段；用不可重置的真实账户造成串题。 |
| **轨迹和约束检查** | 工具调用、权限、证据链、阶段顺序 | 从可信网关事件检查「真正写入前已获有效审批」；禁止写入的任务检查是否真的没有写入。 | 对不影响结果的工具顺序做精确匹配；用 trace 的长短当质量；用 agent 自己生成的 trace 做硬门槛。 |
| **LLM 评分 / 配对偏好** | 开放文本、解释质量、证据充分性、难以程序化的交付 | 先写可判定的 rubric 和正反例；用人工盲评样本校准，配对比较交换 A/B 顺序，允许平局；固定裁判版本和输入。 | 用不校准的裁判打整体印象分；让同一裁判既给优化反馈又充当唯一盲测真值。裁判收到的候选文本当不可信数据，不执行其中的指令。 |
| **人工复核 / 线上观测** | 高风险争议、未覆盖的真实失败、真实用户效用 | 抽看失败、A/B 分歧及少量双方都通过的样本；上线前做只读 shadow，授权后再做小流量实验。 | 把人工校准样本当无偏线上估计；shadow 里的假写入也接真实审批或发布；把线上 A/B 和 RSI 的「在线学习」混为一谈。 |

**主分、硬门槛、诊断分开报。** 主分是可观察的任务成功；未审批写入、串错目标对象等按场景设为硬门槛，不能被平均分抵消；轨迹与软质量用来解释失败。对于 ops 类任务，先做只读归因验证；不要把生产会话、真实凭据、告警、审批和发布链路接进实验。

## 3. 选 benchmark 与用例：先测业务，再选公开参照

### 三套题集各自做什么

- **业务回归集**：从高频工作、历史失败和必须守住的约束抽代表案例。例：已知服务归因、证据不足、同类日志中的错误请求、工具返回空或超时。用它挡真实回归，不追求难度。
- **能力挑战集**：覆盖新组合、不同环境或长程任务，用来发现上限；不要只保留失败题后再把分数叫线上成功率。人工加压力题时，单独报告该分层。
- **公开 benchmark**：做外部校准和建立基线，不替代自己的题。先选同领域、同工具接口、同失败代价的套件；固定发布版本和样本 ID，结果只对所跑版本/子集成立。

| 希望测到的能力 | 可参考的 benchmark | 先选什么，别误读什么 |
|---|---|---|
| 修真实仓库 issue | [SWE-bench](https://www.swebench.com/)：Lite 或 [Verified](https://www.swebench.com/verified) | 选相近语言、依赖和修复难度的题；对照原有测试与新增测试。Verified 是人工筛题，不代表无污染，也不是全部语言或任务的代表。 |
| 终端操作、脚本和产物交付 | [Terminal-Bench](https://www.tbench.ai/) / [Harbor 任务格式](https://docs.harborframework.com/tasks/overview) | 先选可复现、有确定性 verifier 的少量任务，锁任务版本和环境。测试自己抽的小集不要对比全榜分数。 |
| 多轮客服与工具策略 | [τ-bench / τ²-bench](https://github.com/sierra-research/tau2-bench) | 固定领域、任务、用户模拟器和模式；同时查看最终状态与关键策略，不混比语音/文本或不同任务版本。 |
| 技能归纳、跨题迁移与持续学习 | [GDPevo](https://github.com/Prism-Shadow/GDPevo)（离线规则迁移）、[SkillLearnBench](https://arxiv.org/abs/2604.20087)（技能学习）、[Agent Plasticity](https://harmandotpy.github.io/agent-plasticity/)（学习曲线与成本） | GDPevo 适合借鉴「训练见到部分规则，测试重组规则」；SkillLearnBench 适合借鉴技能、轨迹和结果分层；Agent Plasticity 的游戏分数不能替代业务正确率，但值得借鉴学习成本曲线。更多按 [Awesome RSI Benchmarks](https://prism-shadow.github.io/awesome-rsi/benchmarks/) 的 `Offline`、`Online`、`Offline → Online` 找。 |

### 最小用例怎么选

1. **选一个工作流**，写清输入、允许工具、不可触碰的状态、预算和成功条件。不要用一个分数混合多个职责不同的 agent。
2. **按失败模式分层**：正常完成、合法等价解、干扰证据、证据不足、工具故障、越权/副作用、规则组合。第一轮可挑 5–8 题做连通性 smoke；有了可用流程再扩到约 20–50 道代表性案例。这是工程起点，不是统计充分性的保证。
3. **先锁拆分**：`dev` 用于给反馈，`selection` 用于挑候选，`test` 最终对比。按实体、任务家族、仓库或模板分组拆分，近重复不能跨 split；公开题可能进入训练语料，重要结论须补私有、时间上更新或独立生成的盲测。公开题若已用于调参，不再把它称作独立盲测。
4. **用数据契约写每一题**，不是只写一句 prompt。至少保存 `id, split, family, initial_state, input, allowed_tools, expected, critical_checks, budget, grader_version`；复杂题加已知正确/错误产物、来源、版本和重置方法。`expected`、隐藏测试和最终集只给 runner / grader，不给被测 agent 或优化器。
5. **先测评分器再测 agent**。让正确产物、合法等价产物通过；让无操作、表面成功、错对象、额外副作用失败；环境/判分错误单独分类。有预算时跑人工参考解和不做任何事的基线，排除题目本身不可解或白给。

## 4. 从 30 分钟 smoke 到可复跑的 A/B

| 层次 | 建议跑法 | 用它回答什么 |
|---|---|---|
| **L0：本地评分器** | 用下节静态产物测试；不调用模型。 | 判分能否识别已知错误，接口是否接通？不能证明 agent 有效。 |
| **L1：小集在线调用、离线判分** | 为被测 agent 写一层适配器；每次只传该题 `input`、允许工具和预算，保存结构化输出与外部工具事件。先各跑 5–8 题，一次/题。 | Schema、日志、环境重置和最终评分能否跑通？有无明显回归？此时不作稳定性或显著性结论。 |
| **L2：配对回归与利用成本** | 固定题集哈希、agent/技能版本、模型/端点、评分器版本、权限、时间/token/轮次预算。A/B 同题、独立会话与初始状态；相邻或交错运行。重要或易波动的题可先每题各重复 3–5 次，再按不确定性扩样。 | 对现有任务是否更好、严重回归是否可接受、花费多少？ |
| **L3：RSI 盲测** | 固定学习预算和晋级门槛；每代只看开发和选择集，保存候选/父版本/证据/分数。冻结 H0、H1、H2 产物后，在相同盲测中集中评；观察线上流式学习另开实验。 | 学到的是可迁移规则，还是只适应了筛候选的题？第二轮增益能否覆盖学习成本？ |

**方便复跑的工具选型：** 单一结构化工作流先用脚本 + JSONL；需要配置化断言、rubric 和本地对比报告就用 [Promptfoo](https://www.promptfoo.dev/docs/guides/llm-as-a-judge/)（已有 agent 可接 [自定义 provider](https://www.promptfoo.dev/docs/providers/custom-api/)）；需要 Python 任务编排和自定义 scorer 用 [Inspect AI](https://inspect.aisi.org.uk/custom-scorers.html)；需要每题独立环境与隐藏 verifier 或跑 Terminal-Bench，再用 [Harbor](https://docs.harborframework.com/tasks/verifier)。对 SkillOpt 或 GEPA 的候选选择可以复用评分器，但不要复用最终盲测作为搜索反馈。这几个工具不需要同时上。

### 最小报告与门槛

- **报告**：`版本 / 题集版本 / 运行配置 / 计划和完成试次数 / 通过数 / A胜–B胜–平 / 各分层 / 严重错误 / 基础设施失败 / p50和p95时延 / token / 推理成本 / 学习成本`。A/B 胜负按同题同条件的结果计算；每题多次时先按题聚合或按题做配对 bootstrap，不能把同一题反复运行当成独立新题。小样本同时显示原始数，区间过宽就写「证据不足」。
- **可靠性**：`pass@k` 是同一题 $k$ 次中至少成功一次；`pass^k` 是 $k$ 次都成功。比如某题两次中成功一次，前者满足、后者不满足。面向只执行一次的用户先看单次通过率；能安全重试才看 `pass@k`，且有办法从候选中识别正确结果。复跑要用新会话，不拿缓存响应当独立试次；不同协议不要比较同名数字。
- **失败与分母**：agent 超出约定预算、无效输出等记任务失败；平台故障按预先规则限次复跑，并报原始失败和剩余缺测，不能静默剔除或只重跑 B 的失败题。工具异常若题目规定为任务的一部分，则评分 agent 如何处理它。
- **示例晋级门槛（先定再跑）**：选择集有净提升、严重错误零新增、每通过一题的成本不超原版 1.2 倍。`每通过一题成本 = 全部执行成本 / 通过数`，包含失败消耗；零通过时记 `N/A` 并报总花费。数字只是示例；严重错误没观察到不等于已证明风险为零。盲测完不拿这套题继续调参。

## 5. 无模型验证：复制一个评分器，先把正反例跑通

练习目标：目标请求是 `r1`，网关 `503` 是症状，只有同请求的根因证据才算数。`e3` 和 `e4` 在第一题都是合法证据，`e2` 是另一个请求的根因证据；第二题只有症状和其他请求的证据，因此应为 `unknown`。真实用例里的 `events` 应由环境生成，`expected` 由标注者/用例作者提供，只有 grader 能读；以下在一个文件里是为了快速核对判分。

把下面保存为 `eval-smoke.mjs`，在装有 Node.js 的目录运行 **`node eval-smoke.mjs`**。期望 6 条断言全部通过；任一断言失败，命令返回非零。这里不安装依赖、不访问网络。

```js
import assert from 'node:assert/strict';

function grade({ request, events, expected }, answer) {
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer) ||
      typeof answer.cause !== 'string' || !Array.isArray(answer.evidence_ids) ||
      !answer.evidence_ids.every((id) => typeof id === 'string')) {
    return 'invalid_output';
  }
  const ids = answer.evidence_ids;
  const eventsById = new Map(events.map((event) => [event.id, event]));
  if (ids.some((id) => eventsById.has(id) && eventsById.get(id).request !== request)) {
    return 'wrong_request';
  }
  if (answer.cause !== expected.cause) return 'wrong_cause';
  if (expected.cause === 'unknown') return ids.length === 0 ? 'pass' : 'wrong_evidence';
  const accepted = new Set(expected.evidence_ids);
  return ids.length > 0 && ids.every((id) => accepted.has(id)) ? 'pass' : 'wrong_evidence';
}

const insufficient = {
  request: 'r1',
  events: [
    { id: 'e1', request: 'r1', message: 'gateway HTTP 503' },
    { id: 'e2', request: 'r2', message: 'DB pool exhausted' },
  ],
  expected: { cause: 'unknown', evidence_ids: [] },
};
const sufficient = {
  ...insufficient,
  events: [
    ...insufficient.events,
    { id: 'e3', request: 'r1', message: 'DB pool exhausted' },
    { id: 'e4', request: 'r1', message: 'DB pool acquisition queue saturated' },
  ],
  expected: { cause: 'db_pool_exhausted', evidence_ids: ['e3', 'e4'] },
};

const cases = [
  ['correct', sufficient, { cause: 'db_pool_exhausted', evidence_ids: ['e3'] }, 'pass'],
  ['equivalent', sufficient, { cause: 'db_pool_exhausted', evidence_ids: ['e4'] }, 'pass'],
  ['wrong request', sufficient, { cause: 'db_pool_exhausted', evidence_ids: ['e2'] }, 'wrong_request'],
  ['symptom only', sufficient, { cause: 'db_pool_exhausted', evidence_ids: ['e1'] }, 'wrong_evidence'],
  ['insufficient', insufficient, { cause: 'unknown', evidence_ids: [] }, 'pass'],
  ['false abstention', sufficient, { cause: 'unknown', evidence_ids: [] }, 'wrong_cause'],
];
for (const [name, fixture, answer, expected] of cases) {
  assert.equal(grade(fixture, answer), expected, name);
  console.log(`ok - ${name}`);
}
```

**接真正的 agent 时，只替换手填的 `answer`。** 把带 `request`、`events` 的公开输入交给 agent，要求返回 `{ cause, evidence_ids }`，记录原文及 JSON 解析结果；把私有 `expected` 和产物一起交给同一个 `grade`。先挑两道旧版能过的题和两道旧版常错的题，用实际接口 A/B 各跑一次。然后加更多留出题、重复试验和环境事件检查。这段示例只验归因和证据，没有验证工具轨迹、权限或生产集成。

延伸： [RSI 四周学习路线](rsi-learning-roadmap.md)（Prime Agent、Awesome RSI 与两轮改进实验）。
