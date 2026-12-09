# RSI 理论导读：概念、证据与核心论文

当前阶段先梳理三个理论问题：**系统改了什么，改动是否让未来任务变好，改进机制本身是否变得更有效？** 论文按概念奠基与实验判别力排列。付款 Agent 放在最后，作为演示这些区别和检验具体假设的小实验。

## 1. 概念：哪一层在改变？

用一轮更新来定位：系统带着当前状态执行任务，产生轨迹与反馈；**改进器**依据这些反馈提出候选改动；**选择机制**决定是否保留候选；保留的产物进入下一轮。任务状态可以是记忆、技能、提示词、代码或模型权重。改进器可以是固定算法，也可以是自身可改的提示词、程序或策略。两者可能共用同一个模型或程序，但评估时要区分「做任务」和「提出改动」两个角色。

| 概念 | 跨轮继承什么 | 什么证据支持它 |
| --- | --- | --- |
| **单次自我修正** | 当前任务的草稿、批评或中间结果 | 同一任务上，与不修正或同预算重试比较。Self-Refine 是例子；RLM 的递归子调用也发生在任务求解之内。 |
| **持久自我改进** | 后续任务可用的状态，例如技能或权重 | 冻结更新后的状态，与初始或重置状态在独立新任务上配对比较；另外测旧任务保留。ACE 和 STaR 分别提供上下文与权重的例子。 |
| **递归自我改进（严格口径）** | 改进机制的更新也进入后续改进轮 | 先展示改进器确实被改并参与下一轮，再固定被改目标、可见反馈和预算，比较新旧改进器产生的后续增益。结构上形成递归，不等于已经测到更强的改进能力。 |

还有三个容易混同的维度：**自主性**问谁发起、核验和采纳改动；**递归性**问改进机制是否也参与更新；**持续性**问收益能否跨轮、跨任务稳定保留。它们需要分别论证。自动化研发能产出更好的研究成果，循环训练能产出更好的模型，这两种结果都需要额外证据才能支持「产生改进的机制变强」。定义与代表性例子见[上游证据对照](https://github.com/lobehub/awesome-rsi/blob/0c997aedc6dc8f56772c71b0105111780359d85b/docs/evidence-comparison.md)。

## 2. 证据：如何判定它真的学会了改进？

1. **拆开提案、选择和最终评测。** 生成候选所见的反馈、筛选候选的选择集、最终冻结评测承担不同任务。反复按选择集晋级也可能过拟合；最终测试应保留未参与选择的新任务，并报告退步和资源成本。参看 [RRSI](https://arxiv.org/html/2609.24972v3) 与 [Continual-ARC](https://arxiv.org/html/2611.14505v3)。
2. **分别比较状态和改进器。** 要测保留增益，就替换状态、固定评测条件；要测改进器增益，就让新旧改进器分别改同一批起点，在同样反馈和预算下评估它们产出的版本。不同起点的剩余改进空间不同，不能直接用相邻两轮的分差代替这个对照。参看 [Waiting for Gödel §3.2–3.4](https://arxiv.org/html/2612.06167v1#S3.SS2)。
3. **确定结论的适用范围。** 有限预算里出现若干次改进，不能外推无限或加速增长。允许更大的修改范围还会改变泛化条件。Gödel Machines 讨论给定形式假设下「可证明有益」的自改写；[On the Statistical Limits of Self-Improving Agents](https://arxiv.org/abs/2510.04399v3) 则讨论标准 i.i.d. 条件下可达策略族容量与可学习性的关系。这类理论结果和具体 Agent 的实测各自回答不同问题。

## 3. 理论优先的精读顺序

| 顺序 | 论文 | 精读问题 |
| --- | --- | --- |
| 1. 建概念地图 | **[A Survey of Self-Evolving Agents](https://openreview.net/forum?id=CTr3bovS5F)** · TMLR 2026；并读 [From Bounded Self-Refinement to Autonomous Research Loops](https://arxiv.org/abs/2607.07663v2) · 预印本 | 先读 TMLR 综述 §2–7 的定义、分类与评测。用第二篇补上闭环程度和反馈可靠性：谁可以更新什么，又由谁验证？ |
| 2. 看理论起点 | **[Gödel Machines](https://arxiv.org/abs/cs/0309048)** · 经典理论 | 读引言和自改写条件：为什么改写对象可以包含寻找改写的程序？证明依赖哪些假设？经验评测为何不能直接替代这个证明？ |
| 3. 区分修正与学习 | **[Self-Refine](https://arxiv.org/abs/2303.17651)** · NeurIPS 2023；**[STaR](https://arxiv.org/abs/2203.14465v2)** · NeurIPS 2022；**[ACE](https://arxiv.org/html/2510.04618v3)** · ICLR 2026 | 分别追踪一次答案修订、下一轮数据生成用的模型版本、可持续维护的策略手册。每篇画出哪些产物传到下一轮，哪些机制保持固定。 |
| 4. 看经验式自改写 | **[Darwin Gödel Machine](https://arxiv.org/html/2505.22954v3)** · ICLR 2026 | 读 §4.3 与附录表 1：比较固定编辑者和档案选择消融。50/39/23 是各设置搜到的最佳解题分数；再读 [Hyperagents](https://arxiv.org/abs/2603.19461)，找到明确可改的元层。 |
| 5. 检验改进器优势 | **[Waiting for Gödel](https://arxiv.org/html/2612.06167v1#S3.SS2)** · 2026 年 12 月预印本 | 读 §3.2–3.4、§4.3–4.4：固定目标后，演化的编辑者在该实验中未稳定产出更好的改动，多数配置的每次编辑输出 token 较少；看复跑 Hyperagents 时基线提示如何影响结论。 |
| 6. 学习边界和泛化 | **[On the Statistical Limits of Self-Improving Agents](https://arxiv.org/abs/2510.04399v3)** · TMLR 2026；**[RRSI](https://arxiv.org/html/2609.24972v3)**、**[Continual-ARC](https://arxiv.org/html/2611.14505v3)** · 2026 预印本 | 分别看理论假设、选择集以外的迁移、旧能力保留与新任务泛化。练习给同一项结论写出一个能推翻它的实验结果。 |

每篇精读笔记记五项：**修改对象｜反馈来源｜跨轮保留物｜测试与对照｜证据支持到哪一层**。

## 4. 按核心概念查阅

核验日期：**2026-12-08**。以 [LobeHub/awesome-rsi `0c997ae`](https://github.com/lobehub/awesome-rsi/tree/0c997aedc6dc8f56772c71b0105111780359d85b)（2026-11-26）为上游；标「补充」的条目来自上游之外。「原文」是会议、出版商或 arXiv，「PDF」是本地下载的英文版本；PDF 不纳入 Git，在 GitHub 上阅读时请用原文链接。

中文栏区分**作者/机构解读、第三方正文译稿、第三方摘要/笔记**。`未核实` 指未找到可确认的专篇中文资源；仅见解读时仍未确认正式中文版。对主线论文按英文题名、arXiv 号与中文译名，检查原文、作者/机构页及公开检索结果。**本批未确认任何可核验的正式中文全译**；付费或未公开内容不在核验范围。可用[中文清单镜像](https://github.com/fendouai/awesome-rsi-zh)或[中英双语研究地图 BeforeRSI](https://github.com/Cherish0925/BeforeRSI)查术语，两者都不是论文译集。

### 1. 定义与单次自我修正

| 论文 / 出版状态 | 读什么 | 中文核验 |
| --- | --- | --- |
| A Survey of Self-Evolving Agents · TMLR 2026 · [原文](https://openreview.net/forum?id=CTr3bovS5F) · [PDF](pdfs/self-evolving-agents-survey.pdf) | 用 what / when / how / where 给论文定位。 | [中文笔记](https://zhuanlan.zhihu.com/p/2061474940805812832)（第 5 章）。 |
| From Bounded Self-Refinement to Autonomous Research Loops · 2026 预印本 · [原文](https://arxiv.org/abs/2607.07663v2) · [PDF](pdfs/bounded-refinement-rsi-survey.pdf) | 看改变的对象、闭环程度和反馈如何验证。 | 未核实。 |
| Gödel Machines · 经典理论，arXiv 初版 2003 · [原文](https://arxiv.org/abs/cs/0309048) · [PDF](pdfs/godel-machines.pdf) | 证明驱动的自改写；与 DGM 的经验测评比较。 | 未核实。 |
| Self-Refine · NeurIPS 2023 · [原文](https://proceedings.neurips.cc/paper_files/paper/2023/hash/91edff07232fb1b55a505a9e9f6c0ff3-Abstract-Conference.html) · [PDF](pdfs/self-refine.pdf) | 生成、反馈、重写；读表 2，看同一任务的反馈消融。 | [中文精读](https://haozhe-xing.github.io/agent_learning/zh/chapter_planning/06_paper_readings.html)，第三方。 |
| Large Language Models Cannot Self-Correct Reasoning Yet · ICLR 2024 · [原文](https://arxiv.org/abs/2310.01798) · [PDF](pdfs/cannot-self-correct.pdf) | 与 Self-Refine 并读：缺少可靠外部反馈时，自纠可能降分。 | 未核实。 |
| Recursive Language Models · NeurIPS 2026（补充） · [会议](https://neurips.cc/virtual/2026/poster/154541) · [原文](https://arxiv.org/abs/2512.24601v3) · [PDF](pdfs/recursive-language-models.pdf) | 递归调用用于当次长上下文推理；读 §2–3 的 `depth=0` 对照，看外置上下文和子调用各自的作用。 | [第三方 v1 正文译稿](https://m.163.com/dy/article/KLIA4PBU05567BBF.html)，缺附录、参考文献及部分公式；v3 新实验读原文。 |

### 2. 记忆、上下文、提示词与技能

| 论文 / 出版状态 | 读什么 | 中文核验 |
| --- | --- | --- |
| Reflexion · NeurIPS 2023 · [原文](https://proceedings.neurips.cc/paper_files/paper/2023/hash/1b44b878bb782e6954cd888628510e90-Abstract-Conference.html) · [PDF](pdfs/reflexion.pdf) | 用情节记忆改善后续尝试；表 3 分离测试与反思的作用。 | [第三方中文删节笔记](https://blog.csdn.net/xieyan0811/article/details/134910104)。 |
| Agentic Context Engineering（ACE）· ICLR 2026 · [原文](https://openreview.net/forum?id=eC4ygDs02R) · [PDF](pdfs/ace.pdf) | 结构化手册的生成、反思和增量维护。 | [第三方 v1 中英对照](https://aiqianji.com/blog/article/5045)，覆盖正文及部分附录，有图表及内容缺漏。 |
| GEPA · ICLR 2026 Oral（补充） · [原文](https://openreview.net/forum?id=RQm2KQTM5r) · [PDF](pdfs/gepa.pdf) | 从执行轨迹反思并改提示词；读 §3 的 Pareto 选优及 §4 的同预算比较。 | [第三方中文阅读笔记](https://zhongzhuzhou.org/blog/2026-09-21-gepa-%E9%98%85%E8%AF%BB%E7%AC%94%E8%AE%B0-zh)。 |
| SkillOpt · 2026 预印本 · [原文](https://arxiv.org/abs/2605.23904v2) · [PDF](pdfs/skillopt.pdf) | 冻结执行模型，对单一技能文档做小步编辑和独立验证。 | [微软亚洲研究院中文解读](https://www.microsoft.com/en-us/research/articles/skillopt%EF%BC%9A%E6%8A%8A%E6%99%BA%E8%83%BD%E4%BD%93%E7%9A%84%E6%8A%80%E8%83%BD%E5%BD%93%E4%BD%9C%E5%8F%AF%E8%AE%AD%E7%BB%83%E7%9A%84%E5%A4%96%E9%83%A8%E5%8F%82%E6%95%B0)。 |
| SkillOpt-Lite · 2026 预印本（补充） · [原文](https://arxiv.org/abs/2607.03451) · [PDF](pdfs/skillopt-lite.pdf) | 比较完整版与轻量版：哪些环节可以省，独立验证为何保留？ | [第三方中文导读](https://blog.csdn.net/weixin_55221858/article/details/166738069)。 |
| Meta Context Engineering via Agentic Skill Evolution · ICML 2026 · [原文](https://proceedings.mlr.press/v306/ye26g.html) · [PDF](pdfs/meta-context-engineering.pdf) | 正式发表的双层例子：同时更新上下文产物和生成它的技能。 | [第三方中文解读](https://cloud.tencent.com/developer/article/2706287)。 |
| RSIAgent · 2026 预印本 · [原文](https://arxiv.org/abs/2609.15364) · [PDF](pdfs/rsiagent.pdf) | 在陌生环境探索，并把可复用知识冻结后用于新任务。 | [第三方中文解读，§4.1](https://zhuanlan.zhihu.com/p/2095187022415655176)。 |

### 3. Harness、源码与改进器

Harness 包括围绕基础模型的提示、记忆、工具和控制流。读这一组时，明确哪一部分能改，哪一部分由实验固定。

| 论文 / 出版状态 | 读什么 | 中文核验 |
| --- | --- | --- |
| Promptbreeder · ICML 2024 · [原文](https://proceedings.mlr.press/v235/fernando24a.html) · [PDF](pdfs/promptbreeder.pdf) | 区分任务提示与生成下一轮修改的突变提示；两者都进化，外部适应度仍固定。 | [第三方中文摘要与解读](https://www.alphaxiv.org/zh/abs/2309.16797)。 |
| Gödel Agent · ACL 2025 · [原文](https://aclanthology.org/2025.acl-long.1354/) · [PDF](pdfs/godel-agent.pdf) | 看自指改写覆盖哪些部件、论文怎样验证多轮改进。 | [北大王选所中文简介，第 2 篇](https://wict.pku.edu.cn/xwgg/xsj/1201844icst1386595.htm)。 |
| Darwin Gödel Machine · ICLR 2026 · [原文](https://proceedings.iclr.cc/paper_files/paper/2026/hash/aa5f5e6eb6f613ec412f1d948dfa21a5-Abstract-Conference.html) · [PDF](pdfs/darwin-godel-machine.pdf) | 档案保留多条谱系，让后代参与后续修改；对照固定编辑者和无多谱系。 | [第三方早期正文译稿](https://www.c2.org.cn/h-nd-2322.html)，缺附录、参考文献，早于 v3。 |
| Huxley–Gödel Machine · ICLR 2026 Oral · [原文](https://iclr.cc/virtual/2026/oral/10009360) · [PDF](pdfs/huxley-godel-machine.pdf) | 对照 DGM：当前任务做得好的版本，未必最能产生好的后代。 | [第三方中文精读](https://github.com/powehi12/powehi12.github.io/issues/58)。 |
| Hyperagents · 2026 预印本 · [原文](https://arxiv.org/abs/2603.19461) · [PDF](pdfs/hyperagents.pdf) | 同一可编辑程序内区分任务 Agent 与元 Agent；读元层改动、消融和跨域迁移。 | [第三方中文解读](https://www.53ai.com/news/LargeLanguageModel/2026033159164)。 |
| RRSI · 2026 预印本 · [原文](https://arxiv.org/abs/2609.24972v3) · [PDF](pdfs/rrsi.pdf) | 给变更设预算，筛掉贴题、开销大或无效的编辑；比较分布外表现。 | [第三方中文解读](https://www.sohu.com/a/1084794255_129720)。 |
| Skill∞ · 2026 年 10 月预印本（补充） · [原文](https://arxiv.org/abs/2610.35434) · [PDF](pdfs/skill-infinity.pdf) | 把改写技能的流程也写成可复用、可改写的元技能。看 §4 的固定元技能消融和分领域回归。 | [第三方中文笔记](https://waytor.si/zh/articles/2026/11/01/skill-infinity-meta-skill/)。 |
| Self-Improvement Memory · 2026 年 11 月预印本（补充） · [原文](https://arxiv.org/abs/2611.18856v2) · [PDF](pdfs/self-improvement-memory.pdf) | 模型或基准改变后，对比只带旧 Harness 与同时带上变更理由、实测记录；对照[作者项目页](https://lucasxinyu.github.io/sim/)的配对实验。 | [第三方中文视频解读](https://www.youtube.com/watch?v=6ciq8AO6RCg)。 |

### 4. 权重更新、训练数据与多 Agent 共演化

| 论文 / 出版状态 | 读什么 | 中文核验 |
| --- | --- | --- |
| STaR · NeurIPS 2022 · [原文](https://arxiv.org/abs/2203.14465v2) · [PDF](pdfs/star.pdf) | 读算法 1：新版模型生成下一轮解释，但每轮微调从原始检查点开始；筛选仍依赖正确答案。 | [第三方中文学习笔记](https://ac.fzhiy.net/agent-post-training-playbook/cheatsheet-self-improving-llms.html)。 |
| Self-Adapting Language Models（SEAL）· NeurIPS 2025 · [原文](https://proceedings.neurips.cc/paper_files/paper/2025/hash/6b41e04c41726e2a60e456d0a2b961ab-Abstract-Conference.html) · [PDF](pdfs/seal.pdf) | 产生训练数据和更新指令，再测试修改后的权重；区分内层适配与学习怎样生成好更新的外层。 | [第三方中文报道](https://www.51cto.com/article/819445.html)。 |
| Self-Rewarding Language Models · ICML 2024 · [原文](https://arxiv.org/abs/2401.10020) · [PDF](pdfs/self-rewarding-language-models.pdf) | 让模型生成并评判自己的回答，再用这些偏好数据更新权重。 | [第三方中文笔记](https://zhuanlan.zhihu.com/p/683671020)。 |
| Meta-Rewarding Language Models · EMNLP 2025 · [原文](https://aclanthology.org/2025.emnlp-main.583/) · [PDF](pdfs/meta-rewarding-language-models.pdf) | 新增对评判的评判；读 arXiv v2 §3.4，看与 GPT-4 的一致性和与人类的一致性是否同步改善。 | [第三方中文解读](https://www.themoonlight.io/zh/review/meta-rewarding-language-models-self-improving-alignment-with-llm-as-a-meta-judge)。 |
| R-Zero · ICLR 2026 · [原文](https://openreview.net/forum?id=96apU6YzSO) · [PDF](pdfs/r-zero.pdf) | 出题者与解题者共同演化；细读多数票伪标签的可靠性。 | [第三方中文解读](https://hub.baai.ac.cn/paper/b678d26f-d696-48ca-b48a-d8261295e190)。 |
| Evolve as a Team · 2026 预印本 · [原文](https://arxiv.org/abs/2605.29790) · [PDF](pdfs/evolve-as-a-team.pdf) | 多 Agent 在任务后共享经验，保留个体策略与协作结构；区别于一次性辩论。 | [第三方中文速览](https://blog.csdn.net/qq_36671160/article/details/161516074)。 |
| EnvOpt · 2026 年 12 月 v2 预印本（补充） · [原文](https://arxiv.org/abs/2611.41901v2) · [PDF](pdfs/envopt.pdf) | 从可观测的行为问题设计可执行训练环境，再检查是否达成训练目标。 | [微软研究院中文介绍](https://www.microsoft.com/en-us/research/articles/yifan-yang)包含 EnvOpt，小节级。 |
| CoEvo-RSI · 2026 年 12 月预印本（补充） · [原文](https://arxiv.org/abs/2612.06756) · [PDF](pdfs/coevo-rsi.pdf) | 模型权重与 Harness 耦合更新；看分轮配对结果及如何衡量兼容性。以 arXiv ID 区分同名论文。 | 未核实。 |

### 5. 自动科研、具身与开放式演化

| 论文 / 出版状态 | 读什么 | 中文核验 |
| --- | --- | --- |
| Towards End-to-End Automation of AI Research（AI Scientist）· Nature 2026 · [原文](https://doi.org/10.1038/s41586-026-10265-5) · [PDF](pdfs/ai-scientist-nature.pdf) | 研究系统本身的论文发表于 Nature；其中生成的稿件另经 [workshop 评审](https://sakana.ai/ai-scientist-first-publication)。分开看自动做研究与更新研究方法。 | 未核实 Nature 版中文全译。 |
| AIDE² · 2026 预印本 · [原文](https://arxiv.org/abs/2609.26457) · [PDF](pdfs/aide2.pdf) | 8 天内选出 7 次改进；区分内层研究效率的外部迁移，以及仍未充分分辨的外层改进效率。 | [第三方双语阅读笔记](https://github.com/adongwanai/follow-rsi/blob/main/papers/aide2.md)。 |
| Voyager · TMLR 2024 · [原文](https://openreview.net/forum?id=ehfRiF0R3a) · [PDF](pdfs/voyager.pdf) | 环境反馈、可执行技能库、跨任务复用；看 arXiv v2 表 2 的禁用技能库对照。 | [中文学习笔记](https://skyao.net/learning-ai-agent/timeline/2023/voyager/)，第三方。 |
| RISE · RSS 2026 · [原文](https://arxiv.org/abs/2602.11075) · [PDF](pdfs/rise-robot-policy.pdf) | 以组合世界模型生成想象轨迹并更新机器人策略，检查真实任务上的验证。 | [Datawhale 中文复现笔记](https://github.com/datawhalechina/every-embodied/blob/main/17-%E5%85%B7%E8%BA%AB%E4%B8%96%E7%95%8C%E6%A8%A1%E5%9E%8B/RISE%E8%87%AA%E6%88%91%E6%94%B9%E8%BF%9B%E6%9C%BA%E5%99%A8%E4%BA%BA%E7%AD%96%E7%95%A5%E5%A4%8D%E7%8E%B0/README.md)。 |
| Red Queen Gödel Machine · 2026 预印本 · [原文](https://arxiv.org/abs/2606.26294) · [PDF](pdfs/red-queen-godel-machine.pdf) | 评估标准也进入演化，观察哪些比较仍可跨迭代成立。 | 未核实。 |
| FunSearch · Nature 2024 · [原文](https://www.nature.com/articles/s41586-023-06924-6) · [PDF](pdfs/funsearch.pdf) | 学习程序族怎样通过可执行评估演化；LLM 与外部评估器保持固定，持续优化的是候选程序。 | [第三方中文报道](https://hub.baai.ac.cn/view/33552)。 |

具身方向的 12 月补充阅读：[What the Robot Experiments Show](https://arxiv.org/abs/2612.06775)（预印本综述）。与 RISE 并读，区分机器人策略变好与改进策略的机制变好。

### 6. 评测、遗忘与安全边界

| 论文 / 出版状态 | 读什么 | 中文核验 |
| --- | --- | --- |
| Flex-RSI · 2026 年 11 月预印本 · [原文](https://arxiv.org/abs/2611.08946) · [PDF](pdfs/flex-rsi.pdf) | 固定预算下配对比较是否允许改 Harness；分开保存候选的验证与最终隐藏测试。 | [第三方中文摘要](https://www.arxivdaily.com/papers/2611.08946)。 |
| Continual-ARC · 2026 年 11 月预印本 · [原文](https://arxiv.org/abs/2611.14505v3) · [PDF](pdfs/continual-arc.pdf) | 对比继承与重置；读论文报告的 Harness 方案在未见任务上泛化很小或没有增益的结果。 | [第三方中文解读](https://paper.mulanai.com/article/856)。 |
| RecurSciBench · 2026 年 11 月预印本 · [原文](https://arxiv.org/abs/2611.32508) · [PDF](pdfs/recurscibench.pdf) | 把演化后状态冻结，评估同类型、跨类型、跨领域迁移；总分正向仍可与单题退步并存。 | [第三方中文摘要](https://www.arxivdaily.com/papers/2611.32508)。 |
| PostTrainBench · ICML 2026 · [会议](https://icml.cc/virtual/2026/poster/63667) · [原文](https://arxiv.org/abs/2603.08640) · [PDF](pdfs/posttrainbench.pdf) | 用固定 GPU 时间衡量后训练能力；能改进目标模型是 AI 研发能力，不直接证明研究 Agent 自身变强。 | 未核实。 |
| Can Coding Agents Sustain Continual Evolution without Forgetting? · 2026 年 11 月预印本 · [原文](https://arxiv.org/abs/2611.03219) · [PDF](pdfs/continual-harness-forgetting.pdf) | 看不同任务顺序下是否忘掉早期能力，把旧场景回放作为单独评测。 | [第三方中文解读](https://agents-quant.com/blog/harness-evolution-forgetting-harmful-success-audit)；另有[作者实验室英文解读](https://dream.ischool.illinois.edu/blogs/recursive_self_improvement_agents_forget.html)。 |
| How Feedback-Free Self-Evolution Reshapes Agent Skills · 2026 年 11 月预印本 · [原文](https://arxiv.org/abs/2611.25534) · [PDF](pdfs/feedback-free-skill-evolution.pdf) | 不给执行反馈反复改写专家技能后，作者测到技能退化；对照有验证门槛的 SkillOpt。 | 未核实。 |
| Does Failure Feedback Direct Agent Self-Modification? · 2026 年 10 月预印本（补充） · [原文](https://arxiv.org/abs/2610.14662) · [PDF](pdfs/dgm-failure-feedback-study.pdf) | 独立分析 DGM 日志：没有从 145 次合格修改中测到对所选失败的特异性修复优势。 | 未核实。 |
| Waiting for Gödel · 2026 年 12 月预印本（补充） · [原文](https://arxiv.org/abs/2612.06167) · [PDF](pdfs/waiting-for-godel.pdf) | 固定被修改的目标，只替换编辑者，直接量化编辑者优势；同时报告任务增益和编辑成本。 | [第三方中文解读](https://alanhou.org/blog/arxiv-waiting-for-godel-do-self-improving-agents-improve-at-improving/)。 |
| Your Agent May Misevolve · ICLR 2026 · [原文](https://openreview.net/forum?id=Fd1jgQQW28) · [PDF](pdfs/your-agent-may-misevolve.pdf) | 分别检查权重、记忆、工具、流程演化带来的意外退化。 | [第三方中文报道](https://news.17173.com/content/10162025/221510020.shtml)。 |
| On the Statistical Limits of Self-Improving Agents · TMLR 2026 · [原文](https://openreview.net/forum?id=q4vuDMtYgF) · [PDF](pdfs/statistical-limits.pdf) | 读 i.i.d. 假设下的可学习性边界：验证增益和可达策略族容量上限是两道不同的门槛。 | 未核实。 |

## 5. 用付款 Agent 实践与检验理论

1. **改了什么？** 当前 H0 → H1 → H2 继承的是规则列表，提案和评分逻辑固定。它演示了可持久化的规则更新；公开合成夹具上的 `5/8 → 7/8 → 8/8` 不估计真实付款效果。
2. **规则能迁移吗？** 用独立的付款主体、表模板或申请人家族分组，先固定标签，隔离提案反馈、每轮选择集与最终盲测。比较 H0、一次性用完同样反馈的基线，以及预算相近的多轮更新。记录每张付款单的新改对与新改错，至少单列未知收款人、异常科目、公司间代付三个易混场景。
3. **改进器变强了吗？** 若以后允许修改提案策略，固定起始规则、反馈批次、候选试验次数和最终盲测，配对比较旧提案器与新提案器能产出的后续规则。只有这样才能把「判断得更好」与「更会提出改进」区分开。
