# RSI 学习路线：从可验证的 agent 到可改进的 harness

> 适合已经会写代码和测试、想从工程实践进入 RSI 的开发者。主线 4 周 × 每周 2 次，每次 60–90 分钟；不需要 GPU。产出是一套可复跑的本地实验，不是生产系统。本文的练习与验收门槛是教学设计，不是论文原实验。
>
> 入口：[Prime Agent 论文 v1](https://arxiv.org/html/2608.23552v1) 已核对全文；[所给知乎原文](https://zhuanlan.zhihu.com/p/2078900380323279524) 返回 403，未用其他知乎文章替代。本文结合一手论文和官方仓库整理。

如果想先跑通闭环，从[本仓库的付款 intake 案例](../README.md)开始：不调用模型，就能观察两轮规则晋级、一次拒绝和回滚。下面仍以合成日志为独立练习，覆盖本仓库未实现的反馈重试、RLM 对照和外部框架实验。需要设计题集和评分规则时，配合阅读[评测指南](agent-evaluation.md)。

## 0. 先分清四个容易混用的概念

| 实验在改什么 | 更新活多久 | 能得出的结论 | 参考 |
|---|---|---|---|
| 本次任务的答案或计划 | 本次任务 | 多一次反馈或计算帮助解决了任务；不等于学到了可迁移策略 | [Self-Refine](https://arxiv.org/abs/2303.17651) |
| 上下文如何读取、切片和递归调用 | 通常本次推理 | **RLM** 是推理方式：把大输入放在外部环境，通过代码选片段并调用模型；本身不改变未来任务的策略 | [Recursive Language Models](https://arxiv.org/abs/2512.24601) |
| 补充提示、记忆、技能、子 agent 规格或 harness 代码 | 可持久化；作用域取决于实现 | **harness 层自改进**：轨迹促成策略更新，更新影响后续行为；模型权重可以冻结 | [Continual Harness](https://arxiv.org/html/2605.09998v1)、[Prime Agent §2.5](https://arxiv.org/html/2608.23552v1#S2.SS5) |
| 模型权重或训练环节 | 后续 checkpoint 或训练轮次 | 权重级自训练或 model–harness 共学习；需要单独的训练、对照和泛化证据 | [STaR](https://arxiv.org/abs/2203.14465)、[Continual Harness §3.3 / §4.5](https://arxiv.org/html/2605.09998v1) |

另有**自动科研**：让 agent 持续提出假设、跑实验、筛选结果，例如优化一个独立的 nanoGPT 训练方案。研究对象变好，不等于负责研究的 agent 变强。即使 agent 自己变强，也不等于它变得更擅长改进自己，更不等于改进会持续加速。

本文把「有界的 harness 自改进」定义为：**从轨迹中提出持久化变更，让更新后的版本解决下一批任务，再通过对照决定是否保留**。应用任务内闭环是 `执行 → 验证 → 重试`；外层则是 `收集轨迹 → 提出策略变更 → 独立评估 → 人工批准或拒绝 → 下一轮用新版本收集轨迹`。区分「学到一条规则」、「规则可迁移」、「改进机制本身更强」这三种证据。

## 1. 读 Prime Agent：按问题找章节，不按页码通读

1. **§2.2、图 2：状态放在哪？** L0 是模型权重，L1 是当前 token 上下文，L2 是持久 REPL、子会话等可编程状态，L3 是落盘历史和可复用知识。问：清空上下文、重启进程、创建新会话，哪些状态还在？不要把摘要、内存快照和会话间共享混为一谈。
2. **§2.3–2.4、附录 B：递归的是什么？** 每个会话有自己的 IPython 环境；论文描述的异步 `rlm` 返回的是可追踪的子会话句柄，不是子任务答案。子会话通过消息返回结果。第一版实验先不做并发和 daemon。
3. **§2.5：改进对象是什么？** `/refine` 基于轨迹修改补充状态，保留版本与来源，不重写基础系统提示，不更新权重。默认会话局部；跨会话复用需要明确的全局范围或显式导入，不能把“能恢复同一会话”当“新会话已学会”。
4. **§2.6：什么叫任务成功？** 终止条件由任务的可验证条件决定；还要有轮数、token 和墙钟预算。若有子 agent，把父子费用都计入，不拿 root token 单独做成本比较。
5. **§3.1、§3.3、§3.5：数据支持什么结论？** ARC-AGI-3 的部分参考点来自外部报告，不能把 30%→95.5% 全归因于 harness，更不能归因于 `/refine`。nanoGPT 对比中作者称最终纪录的 harness 差异相对实验噪声较小，但观察到 REPL 改变了实验方式。Factorio 轨迹里，refinement 也会把偏离任务真实目标的捷径固化成技能；会积累经验不代表会积累正确经验。

实现阅读入口：[Prime Agent 官方仓库](https://github.com/PrimeIntellect-ai/prime-agent)。现行实现与论文时期并不完全相同：官方有 [Rust 重写说明](https://www.primeintellect.ai/blog/prime-agent-rust)。做实验时固定版本，以该版本帮助和文档为准，不照抄论文里的工具 API。

## 2. 用一个贯穿项目练习：合成日志归因

输入是小型 JSONL 日志，输出固定为 `{"cause": "…", "evidence_ids": ["…"]}`；信息不足允许 `cause: "unknown"`，不要把所有任务都设计成必有答案。选择这个任务是因为能用程序验证证据，不需要授予任何生产权限。

**第一题：找 `r1` 的失败原因。**

```jsonl
{"id":"e1","request":"r1","source":"gateway","event":"request_started"}
{"id":"e2","request":"r9","source":"worker","event":"db_pool_exhausted"}
{"id":"e3","request":"r1","source":"worker","event":"db_pool_exhausted"}
{"id":"e4","request":"r1","source":"gateway","event":"upstream_503"}
```

这个合成任务约定 worker 的 `db_pool_exhausted` 是根因证据，网关的 `upstream_503` 是症状。正确根因是 `db_pool_exhausted`，必需证据是 `e3`；`e2` 属于其他请求，不能接受；`e4` 可以作为辅助证据，但不能单独拿来判定。第一刀：写出评分器，并手工喂它正确、串请求、只有症状三份答案，应分别判成通过、失败、失败。

**实验约束：** 按故障情景或生成模板分组切分，不要随机把同模板的近似副本拆到不同集合。建议先做练习/提案 `dev` 12 题、候选筛选 `validation` 8 题、最终盲测 `test` 12 题，再按需要扩容。agent 只能看到当前输入和允许反馈的开发题结果；隐藏标签、评分器和验收门不挂进 agent 可读或可写空间。最终 `test` 只在选型完成后跑一次；如果根据测试结果再改，下一次要换新盲集。小样本用于跑通方法，不用来宣称统计显著。

## 3. 四周八步：每节都有产物和过关条件

| 周 / 节 | 先读 | 动手做 | 过关条件 |
|---|---|---|---|
| **W1 / 1：先写 verifier** | Prime Agent §2.6 | 用 Python 或 TypeScript 写上面那道题；先校验 JSON schema，再判根因、必需证据和跨请求错误。补齐 `unknown`、同症状不同根因、乱序、错误请求 ID 等反例。预先定义任务满分条件。 | 手写正反例都判对；给出可单独运行的评分入口。 |
| **W1 / 2：跑静态 H0** | [ReAct 摘要](https://arxiv.org/abs/2210.03629)、Prime Agent §2.2 | 固定模型、提示、模型参数、任务快照。先让模型直接给结构化答案；记录 `case_id`、`harness_version`、可见输入、输出、判分、耗时、token、错误类。用 mock 先检查记录与停止逻辑，再接真实模型。 | 能对同一批开发题复跑并复查至少一条失败轨迹；区分模型错误、工具超时和验证错误。 |
| **W2 / 3：做单任务反馈闭环** | [Self-Refine](https://arxiv.org/abs/2303.17651)、[Reflexion](https://arxiv.org/abs/2303.11366) | 对 `dev` 的失败给一次不含标准答案的反馈，例如「证据与目标请求不一致」，允许最多一次重试；不跨任务保存。加一个同等两次模型调用、不给判分反馈的对照；第二次同样可见首答，让对照检验反馈本身而不只是多调用。 | 分别记录首答通过、重试救回、额外成本；能解释为什么过关不等于跨任务学习。 |
| **W2 / 4：做最小 RLM 对照** | [RLM 论文](https://arxiv.org/abs/2512.24601)、Prime Agent §2.3 | 把日志放在外部文件，提供受限的 `search(request)` / `slice(start, limit)`；先用程序过滤，再允许一次片段级模型子调用。对比直接输入、仅过滤、过滤+子调用，固定总调用/token 预算，记下真实花费。这个练习是 RLM 思路的最小近似，不是完整复现。 | 父调用只看到选中的片段和汇总；正确率相近时也能比较成本，并说清楚收益可能来自过滤而非递归。 |
| **W3 / 5：实现版本化 refiner** | [Continual Harness §3.1–3.2](https://arxiv.org/html/2605.09998v1)、Prime Agent §2.5 | 先人工从两条开发失败提炼一条补充规则，再让 refiner 生成同格式候选。每次只改一条补充提示，不开放 shell、技能代码、基础指令或权限变更；记录父版本、轨迹 ID、变更理由、预期副作用。 | 新进程加载指定版本；可切回父版本；提案不能自行批准，也不能改评分器。 |
| **W3 / 6：做两代、带对照的演化** | [GEPA](https://arxiv.org/abs/2507.19457) 摘要与方法 | 生成 H1 候选，对验证集与 H0 做成对比较；人工决定接收/拒绝。再拿当前胜出版本在下一批开发题上的**新轨迹**生成 H2 候选。最终盲测比较静态 H0、冻结在首个获准版本、继续迭代版；各组固定 task-agent 推理预算，另计 refiner 与搜索成本。 | 至少完成两轮闭环，有拒绝/回滚记录也算完成；用新任务结果而不是开发集分数判定迁移。 |
| **W4 / 7：把机制映射回 Prime Agent** | Prime Agent §2.2–2.6 与官方仓库 | 在无生产凭据的隔离环境固定版本，用同一开发案例跑一次；比较 `/refine` 前后的补充状态，在同会话继续，重启恢复，再开全新会话检查作用域。需要跨会话比较时显式导入同一候选或使用受控的共享范围，不在全局盲开。 | 有可检查的前后差异、作用域验证、回滚记录；知道 REPL/daemon 与执行隔离不是一回事。 |
| **W4 / 8：做一个小型消融报告** | Prime Agent §3.1、§3.3、§3.5 | 跑最终盲测，报告逐题输赢、通过数/总数、严重回归、每成功任务成本。若预算允许，用同一批题重复 3 次并报告波动；可控时固定种子，但记录供应商非确定性。若研究 RLM 与 refinement 的独立贡献，再加 2×2 对照：两者都关、只开 RLM、只开 refinement、都开。 | 报告能回答「改了什么、改善在哪、退化在哪、花了什么代价、什么没被证明」。零提升可接受。 |

## 4. W3 可以直接照做的晋级流程

**示例提案**（`dev-02`、`dev-07` 是练习占位，不代表已跑数据）：

```json
{
  "parent_version": "H0",
  "evidence_ids": ["dev-02", "dev-07"],
  "target": "supplemental_prompt",
  "patch": "先按目标 request 关联日志；不要用其他 request 的根因证据；缺少同请求的根因证据时输出 unknown。",
  "expected_gain": "减少跨请求串证据",
  "possible_regression": "如果日志没有 request 但有可靠的 trace 映射，可能过度拒答。"
}
```

1. **固定规则。** 例如：验证集至少多通过 1 道、不能新增跨请求证据误用、每题平均 token 不超过基线的 1.2 倍。阈值是教学示例，必须在看候选结果前定；把拒答过多纳入正确率和失败分类。
2. **分别跑父版本和候选。** 两边使用相同输入和推理限额，做逐题配对；不能让候选靠对方没有的工具或更多重试偷偷获胜。评分进程不接受 agent 自报的成功状态。
3. **人工批准晋级。** 保留 `version, parent, evidence, decision, score, cost`；用版本指针选择生效状态，拒绝候选也留档。没过关就沿用父版本。回滚只是撤销行为配置，不能撤销已经发生的外部动作。
4. **下一轮换开发输入。** 用当前版本采新轨迹，继续搜索有价值的单一变更；设最大候选数两三个和预算上限，避免一直挑到验证集偶然获胜。最终比较冻结 H1 与迭代版，判断第二轮是否真带来增量。

**实验记录模板：** `版本 | 模型/设置 | 题集快照 | 通过数/总数 | 赢/输/平 | 严重错误数 | 总 token | 总耗时 | refiner 额外成本 | 决策`。`总成本 ÷ 通过数` 时要把失败消耗算进分子；没有通过项时标 `N/A`，同时报告总支出。不要用最终最好的一次替代所有运行，也不要只报告平均分而隐藏严重回归。

## 5. 主线之后再分叉

- **提示优化 → harness 代码搜索。** 先读 [GEPA](https://arxiv.org/abs/2507.19457)（从轨迹反思并搜索 prompt），再看 [Meta-Harness](https://arxiv.org/abs/2603.28052)（外部 proposer 看候选代码、分数和轨迹，搜索 harness 实现），最后读 [Darwin Gödel Machine](https://arxiv.org/abs/2505.22954)（保留不同 agent 版本的档案并从中采样，让候选编辑自身代码）。分清「外部固定优化器改 agent」「更新后的 agent 参与改下一代」「已经证明改进能力本身增强」；最后一项需要在同预算下对比固定 refiner 与演化后 refiner 在新开发任务上产出的候选质量，不能靠主任务分数推断。
- **自动科研。** 先读 [Karpathy autoresearch](https://github.com/karpathy/autoresearch) 的 `program.md`，看它怎么划定可变实验对象、固定评测和预算；再读 [Prime Intellect 的 nanoGPT optimizer speedrun](https://www.primeintellect.ai/blog/measuring-autonomous-research)。前者是固定训练时间比 `val_bpb`，后者是到固定验证损失所需的训练步数，不能直接横比。先在 CPU 上用合成任务练「一个假设 → 多次验证 → 保留或拒绝」；不必先买 GPU。
- **权重级共学习。** 先补 SFT、训练/验证分离与 checkpoint 对比，再读 [STaR](https://arxiv.org/abs/2203.14465) 和 Continual Harness §3.3、§4.5。后者的权重实验包含外部 teacher 重新标注与 SFT，不是 Prime Agent 的 `/refine`。最小研究设计比较固定/更新模型 × 固定/更新 harness 四组；另做独立新任务评估，不只看同一环境里累计的里程碑。

**实践建议：** 学习实验用合成日志、独立实验目录和有限预算，不接生产告警、审批或发布系统。第一周用一个固定的执行器加独立评分脚本就够；想观察策略如何跨会话复用，再试 Prime Agent。

## 6. 开源实践项目：先选要改变的那一层

**复现论文机制选 Prime Agent；验证技能是否真的变好选 SkillOpt；已有执行器和评分器、只想优化规则文本选 GEPA；确认瓶颈在检索或上下文实现后，再看 Meta-Harness / RRSI。** 这些项目在这里比较的都是冻结目标模型权重的路径。源码开源不代表模型调用或 benchmark 免费。

| 项目 | 已实现的闭环 | 适合做什么 / 证据边界 |
|---|---|---|
| [Prime Agent](https://github.com/PrimeIntellect-ai/prime-agent)（MIT） | 持久 REPL 和递归子调用做单次推理；`/refine` 从本次轨迹更新补充状态，默认会话级，快照支持回滚。 | [原论文](https://arxiv.org/abs/2608.23552)的直接实践。观察原会话、恢复会话、全新会话分别看到什么；一次 refinement 写入成功不等于盲测有收益。 |
| [Microsoft SkillOpt](https://github.com/microsoft/SkillOpt)（MIT） | 目标模型跑任务 → 优化器提出有界的文本编辑 → 验证集决定是否接受 → 输出 `best_skill.md`；发布流程可人工审查。 | 最贴合路线的第 5–6 步。先走官方 [SearchQA 教程](https://github.com/microsoft/SkillOpt/blob/main/docs/guide/first-experiment.md)看 `history.json`、逐轮产物和 `valid_unseen`，再决定是否给自己的任务实现 adapter。[论文](https://arxiv.org/abs/2605.23904)中的结果不直接等同于任何业务任务的收益。 |
| [SkillOpt-Sleep](https://microsoft.github.io/SkillOpt/docs/sleep/)（同一仓库、独立预览入口） | 读取会话 → 筛出重复任务 → 回放与验证 → 暂存技能或记忆提案供人审核。 | 适合观察离线学习如何把历史失败转成待审提案。用合成轨迹验证提案和审查流程；要证明提案提升了表现，仍需用固定执行器在独立题集上评测。 |
| [GEPA](https://github.com/gepa-ai/gepa)（MIT，可独立用或接 DSPy） | 优化器从评分及自然语言失败反馈提出多个候选，按验证结果搜索。调用方式参考 [自定义系统示例](https://gepa-ai.github.io/gepa/)。 | 最容易接路线里的现成评分器：只允许修改一个规则文本，评分脚本和最终题集不交给优化器。不负责技能发现、在线生效或生产回滚。 |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) / [Self-Evolution](https://github.com/NousResearch/hermes-agent-self-evolution) | 主项目会跨会话沉淀 [记忆与技能](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills)；独立实验仓用 DSPy 做技能优化，导出基线、候选和评分。 | 适合观察日用 agent 如何沉淀经验，而非首选严格复现框架。实验仓 README 仅标记技能阶段已实现；[入口源码](https://github.com/NousResearch/hermes-agent-self-evolution/blob/main/evolution/skills/evolve_skill.py)中测试是可选的、GEPA 出错会回退到 MIPROv2，正常路径保存本地结果，不能把 README 的完整路线图当成已实现的自动 PR 和代码进化。 |
| [Meta-Harness](https://github.com/stanford-iris-lab/meta-harness)（MIT）/ [Google Research RRSI](https://github.com/google-research/rrsi)（Apache 2.0） | 外层 proposer 看候选代码、分数和轨迹，提出 harness 实现改动。RRSI 加了改动预算、题集泄漏审查、噪声门槛和 token 成本规则。 | 读代码从 Meta-Harness 的文本分类参考实验起步。RRSI README 对照同一起点：Terminal-Bench 2.1 搜索集 **74.2% → 80.2%**，独立 SWE-bench Verified **82.0% → 83.8%**。这是上游特定实验，不是跨项目排名；外层优化器能改 harness 也不等于已经证明它更擅长改下一代。 |

[SkillOpt-Sleep 的上游结果](https://microsoft.github.io/SkillOpt/docs/sleep/RESULTS.html)有一个值得复查的反例：单种子 SearchQA 压力实验中，无门槛版本从 55.4% 跌到 2.6%，有门槛版本维持 57.0%。这说明该设置下门槛挡住了坏改动，不说明开启门槛就会涨分，也不能推广到生产流量。

### 最小实验：只学习一条规则

1. **固定评测。** 复用本手册的合成日志；按故障家族或生成模板划分开发、候选选择和最终盲测，而不是随机拆开近重复题。评分按根因、证据归属和 `unknown` 判定。
2. **只优化 Markdown。** 用 GEPA 接现成的评分器，或者先按 SkillOpt 的 SearchQA 教程跑完整流程，再接自定义 benchmark。固定执行模型、工具、推理预算和评分器；每轮只允许改一条规则。先两轮，再决定是否扩大搜索。
3. **检验第二轮的增量。** 在同一盲测快照上比 H0、第一轮后冻结版、继续迭代版。报告逐题胜负、错引证据数、误拒答、推理成本和优化成本；看结果前约定晋级门槛，人工审 diff，失败或严重回归就不采用。盲测结果不能再回流挑候选。

核验范围：上游源码、文档、论文和发布说明；未安装或运行这些项目。

## 7. 用 Awesome RSI 找方法、找评测，不把目录当运行时

[Awesome RSI](https://github.com/Prism-Shadow/awesome-rsi) 是 PrismShadow 维护的公开研究索引和[交互网站](https://prism-shadow.github.io/awesome-rsi/)，不是装上就能执行自改进的 agent。它收录方法、评测和系统；本次查看的 README 列出 163 篇方法论文、34 篇评测论文和 3 个系统，随维护变化。[网站源码说明](https://github.com/Prism-Shadow/awesome-rsi/blob/main/site/README.md)显示仓库主要维护目录数据、分类、引用图与 React/Vite 前端。收录不意味着有可运行源码，引用关系也不代表复现成功或效果更好。

配套[综述](https://arxiv.org/abs/2610.14625)用九个维度、四组问题描述 RSI：**改什么**（权重、代码、上下文、记忆、技能等）、**谁来改、怎么分工**、**什么时候改、改动在哪些任务中生效**、**用什么反馈决定保留**。另一条线用深度学习中的优化、正则化和持续学习帮助理解搜索与过拟合。目录采用较宽的纳入范围，既包括显式自改写，也包括依靠经验改进后续任务；任务得分提升，不等于已经证明优化器变得更会提出改动。

### 按四周路线使用它

1. **第 1 周：先定怎么测。** 从双语 [Understanding RSI](https://prism-shadow.github.io/awesome-rsi/blog/understanding-rsi/) 和 [Benchmarks](https://prism-shadow.github.io/awesome-rsi/benchmarks/) 开始。第一版用 `Offline`：先学、再冻结、最后盲测。`Online` 是在任务流里边跑边更新；`Offline → Online` 是离线得到初版，再在后续任务流继续更新，不是仅仅把离线产物部署上线。
2. **第 2–3 周：再选改进方法。** 在 [Methods & Systems](https://prism-shadow.github.io/awesome-rsi/methods/) 从 `Skill` / `Context` 开始，留意反馈来自环境、独立评分器还是模型自评，并保持目标模型冻结。复用第 6 节的 GEPA / SkillOpt。想加强改动可追溯性，再看索引里的 [EviSkill](https://arxiv.org/abs/2610.05030) 与[公开实现](https://github.com/Zhouyaner/EviSkill)：给每条候选规则绑定失败证据，只回放关联片段判断局部效果，再用独立验证决定整份技能是否晋级。先借鉴证据卡，不必更换优化器。
3. **第 4 周：检查迁移，而不是只看候选分。** 比较原版、第一轮冻结版和继续迭代版。借鉴 [GDPevo](https://github.com/Prism-Shadow/GDPevo) 的规则重组：开发题分别含「多个请求都有 503」和「目标请求证据不足」，盲测把两条规则放在同一条新日志里。期待输出 `unknown`，不能借用另一请求的根因。要研究在线学习时，再参考 [SkillLearnBench](https://arxiv.org/abs/2604.20087)；该论文报告外部反馈有助于多轮改进，单靠自反馈可能漂移。

### PrismShadow 的三个东西别混用

- **Awesome RSI 是索引。** 用来找备选方案和评测设计。[Citation Graph](https://prism-shadow.github.io/awesome-rsi/graph/)适合从 Prime Agent 或 RRSI 向外找相关工作，不适合当排行榜。
- **GDPevo 是评测。** [论文](https://arxiv.org/abs/2608.03764)与数据仓库公开；V2 有 24 组、240 题，每组 5 道训练题与 5 道留出题，通过重组业务规则测迁移。上游完整 V2 对照里，有标准答案示范的 `fewshot` 在四个配置中均高于 `reflect-3`；两种监督信号不同，不能解读为反思无用。对自己的 PoC，可加一个等信息、尽量等预算的「用同一批反馈一次性写规则」对照，测迭代本身是否值得。
- **[PenguinHarness](https://github.com/Prism-Shadow/penguin-harness) 才是可执行平台。** [v0.2.21 发布说明](https://github.com/Prism-Shadow/penguin-harness/releases/tag/v0.2.21)确认 Self-Evolution Workbench 随发行版提供；[插件仓](https://github.com/Prism-Shadow/penguin-harness-rsi-platform)说明了评测导入、运行和评分历史。它适合在同一界面比较多种优化策略、查看快照和分数；同名插件不等于原论文实现或结果可直接复现。如果用它比较优化策略，先固定任务和评分规则，避免把更换评测环境带来的差异归因给学习方法。

本节核对了索引 README、网站源码说明、综述、相关论文和发布说明；没有构建网站、安装 PenguinHarness 或跑 benchmark。
