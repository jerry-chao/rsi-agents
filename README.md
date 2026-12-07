# RSI 求职 Agent：让岗位筛选从纠错中学习

这是一个**本地、只读的岗位筛选原型**：你自己提供 JD 和求职偏好，它输出「优先考虑 / 待核实 / 不符合」和原文证据。你标注几个误筛案例，Agent 会提出一条新规则，用另一批岗位验证，过关才更新策略。它不会抓取岗位、读取真实简历、联系招聘方或投递。`shortlist` 表示值得进一步看，不代表已经满足岗位要求。

场景来自北京求职中的三个方向：FDE、即时通讯、消息中间件。示例岗位和反馈全部为合成数据，不代表你的实际偏好，也不是招聘市场调查结果。

## 1. 五分钟：用合成岗位跑整个闭环

需要 Node.js 20+，无需安装依赖或设置 API Key。从本仓库根目录运行：

```sh
node cli.mjs demo
node --test agent.test.mjs
```

| 阶段 | 学什么 | 会看到什么 |
|---|---|---|
| H0 | 不学习，仅用配置的城市和目标方向线索 | 已知地点不匹配为 `skip`；地点未知或缺乏方向线索为 `review`。 |
| H1 | 多个反馈表明：标为 FDE 但偏售前/商机拓展的岗位应先核实 | 从反馈提议 `presales`，选择集得分由 1/2 变成 2/2，因此晋级。不是所有客户交付岗位都被降权。 |
| H2 | 从新批次学会区分「目标方向匹配」和「夜间轮值需要确认」 | 从当前 H1 出发提议 `heavy_oncall`，选择集由 2/3 变成 3/3；H1 保持不动，可作对照。 |
| 拒绝候选 | `驻场` 命中不等于要求驻场 | `onsite` 能纠正一题，却把「不要求驻场」误转为待核实；出现逐题回归，仍用 H2。 |
| 留出评测 | 同一批题配对比较 H0、H1、H2 | 分别是 5/8、7/8、8/8；第二轮比 H1 多对一题。只是教学夹具，不是效果估计。 |
| 回滚 | 还原上一版本，不删除历史 | 夜间值班岗位从 `review` 恢复为 `shortlist`；H2 仍可单独评估或重新激活。 |

## 2. 用可持久化命令重做一次

以下在本目录运行，`job-lab` 必须尚不存在。夹具是合成的；使用个人数据时，请选一个不纳入共享或 Git 的目录，不要提交岗位文件、个人偏好或状态历史。

```sh
node cli.mjs fixtures job-lab
node cli.mjs init job-lab/profile.json job-lab/state.json
node cli.mjs screen job-lab/state.json job-lab/jobs.json
node cli.mjs refine job-lab/state.json job-lab/feedback-1.json job-lab/selection-1.json
node cli.mjs refine job-lab/state.json job-lab/feedback-2.json job-lab/selection-2.json
node cli.mjs refine job-lab/state.json job-lab/feedback-3.json job-lab/selection-3.json
node cli.mjs eval job-lab/state.json job-lab/test.json H0 H1 H2
node cli.mjs rollback job-lab/state.json H1
node cli.mjs screen job-lab/state.json job-lab/jobs.json
```

- **`screen`** 用活动版本筛收件箱，给出 `decision`、`reason` 和触发决定的原文；`review` 是追问而非拒绝。
- **`refine`** 仅从该轮反馈提案，要求至少两条不同岗位的人工标注支持且没有矛盾反馈；一轮最多试一个规则。选择集必须净增且原来正确的题不能变错。这个实验按预先固定的门槛自动晋级到**本地策略**，不触发任何外部动作。
- **`eval`** 只读，不改变版本，不把测试样例传给 refiner。报告逐题结果和相邻指定版本的配对胜/负/平。要并列和 H0 对照可分别指定 `H0 H1`、`H0 H2`。
- **`state.json`** 保存冻结的 profile、活动指针、通过的规则版本和候选审计记录。`init` 不覆盖旧文件；别手改状态或并发运行多个写命令。回滚只改变活动版本。

## 3. 从合成数据换成自己的 5–10 个岗位

1. **配置偏好。** 编辑一份自己的 `profile.json`，例如 `{ "allowedCities": ["北京", "远程"], "targetTerms": ["FDE", "即时通讯", "消息中间件"] }`。用它创建新 state；改城市或目标方向要重新建基线，不要把它和策略更新混算。
2. **录入 JD。** `jobs.json` 是数组，每条形如 `{ "id": "job-001", "title": "消息中间件研发", "city": "北京", "description": "复制职责与要求正文" }`。地点不确定时省略 `city`，不要从地名猜远程政策。当前城市是你录入的事实，`targetTerms` 只是字面匹配，不是技能或资历推断。
3. **先标标签，再看候选。** `feedback`、`selection`、`test` 都是数组，每条形如 `{ "job": { ... }, "expected": "review" }`，其中 `job` 使用上面的字段。`shortlist` = 值得继续，`review` = 有需确认问题，`skip` = 地点明确不合适。拿至少两个不同岗位作为同类纠错，另留不同行业或雇主的对照；转载和近重复不要跨集合。程序只检查 ID，不能检测内容近重复。5–10 个岗位够练一轮流程，不能支撑两轮因果结论；要检验学习效果，再积累新的独立批次和最终盲测。
4. **按错例写验证。** 如果新规则是「偏售前先确认」，验证集至少要有一条明确售前岗和一条真正的客户现场技术交付岗。盲测可把售前与夜间轮值线索组合，但不要把盲测题贴给 refiner 或读了结果再改候选。
5. **人工决定下一步。** 优先看 `shortlist`，再把 `review` 的原文变成待问招聘方的问题。不要把这个规则筛选器当成投递决策或资格判定。

## 4. 它练到了哪些 RSI 概念？

| 概念 | 本实验的实现与边界 |
|---|---|
| 轨迹与外部反馈 | 初次筛选有版本、决定、理由和证据；纠错由人给，不靠模型给自己打分。 |
| 固定基础行为、迭代外部状态 | 固定地点门槛、评分器和规则提案算法；只有已接受的规则列表跨进程继承。第二轮在 H1 上执行并提出 H2。 |
| 选择、预算与回归 | 每轮只试一个候选，按选择集晋级；错误规则与拒绝证据保留在审计记录里。 |
| 迁移与对照 | 留出集里包含跨方向和规则组合；H1 冻结组用来衡量继续迭代的额外收益。演示夹具公开可读，不是真实未知数据。要证明迭代本身优于一次性归纳，还需同反馈、近似等预算的单次对照。 |
| RLM 与更强 RSI 主张 | 此版只是检索原文片段，不是 RLM 的 REPL/递归子调用；也没有训练权重、修改 agent 源码或优化 refiner。后续可以在同一盲测上比较「整段 JD」与「引用片段」两种模型输入，再单独检验递归子调用的作用。 |

规则词表目前只有 `presales`、`heavy_oncall`、`onsite`，均只能把 `shortlist` 转成 `review`，不能学习新的地点、修正漏筛、理解所有否定句或自动判断岗位真伪。它是确定性学习实验，不依赖 LLM；不要用合成题成绩外推真实求职结果。

## 5. RSI 学习与评测资料

- [RSI 四周学习路线](docs/rsi-learning-roadmap.md)：从固定评分器和基线开始，逐步练习反馈重试、RLM 对照、策略晋级和回滚；也收录了 Prime Agent、GEPA、SkillOpt 和 Awesome RSI 的选用建议。
- [Agent 与 RSI 评测实战](docs/agent-evaluation.md)：如何选 benchmark、拆分题集、写评分器并做配对 A/B；附一个不需要模型的评分器示例，以及如何把这些方法用到本仓库的岗位筛选实验。

建议先跑第 1 节的 `demo`，再读评测指南设计自己的留出题。想补理论或尝试外部工具时，再按四周路线练习。
