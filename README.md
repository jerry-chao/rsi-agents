# RSI 付款 Agent：让付款单 intake 从纠错中学习

这是一个**本地、确定性的付款单 intake 策略原型**，用 `general-agents` 付款 Agent 的真实业务面做实验：主体确认、字段完整性、主数据、10 个会计科目、重复识别、审批决策。你给它一批付款单并标注几个误判，它会提出一条新规则，用另一批付款单验证，过关才晋级。它**不连微信、不读真实流水、不发审批表、不生成正式付款单、不移动任何钱**。

原型只模拟「把一张单子判成 `accept`（可提交审批）/ `review`（需向申请人确认）/ `reject`（不按付款单处理）」这一层，以及围绕它的有界规则学习。真实的 WeCom 收发、Excel 渲染、审批人白名单和内存批次在 `general-agents` 里，本仓库不复制它们。

## 1. 五分钟：用合成付款单跑整个闭环

需要 Node.js 20+，无需安装依赖或设置 API Key。从本仓库根目录运行：

```sh
node cli.mjs demo
node --test agent.test.mjs
```

| 阶段 | 学什么 | 会看到什么 |
|---|---|---|
| H0 | 不学习，只用固定门槛 | 缺收款人或金额为 `reject`；主体未知为 `review`；未接入的主体为 `reject`；其余为 `accept`。 |
| H1 | 多条反馈表明：收款人不在主数据时应先核实 | 从反馈提议 `payee_not_master`，选择集得分由 1/2 变成 2/2，晋级。 |
| H2 | 从新批次学会：会计科目不在既定 10 项内需确认 | 从 H1 提议 `subject_unknown`，选择集由 1/3 变成 3/3；H1 保持不动，可作对照。 |
| 拒绝候选 | 主数据里的「公司」是收款方的公司，不是付款方 | `company_conflict` 能纠正两题，却把一笔合法的公司间代付误转为待核实；出现逐题回归，仍用 H2。 |
| 留出评测 | 同一批题配对比较 H0、H1、H2 | 分别是 5/8、7/8、8/8；第二轮比 H1 多对一题。只是教学夹具，不是效果估计。 |
| 回滚 | 还原上一版本，不删除历史 | 科目异常的单子从 `review` 恢复为 `accept`；H2 仍可单独评估或重新激活。 |

## 2. 用可持久化命令重做一次

以下在本目录运行，`pay-lab` 必须尚不存在。夹具是合成的；使用真实业务数据时，请选一个不纳入共享或 Git 的目录，不要提交付款文件、个人偏好或状态历史。

```sh
node cli.mjs fixtures pay-lab
node cli.mjs init pay-lab/profile.json pay-lab/state.json
node cli.mjs screen pay-lab/state.json pay-lab/sheets.json
node cli.mjs refine pay-lab/state.json pay-lab/feedback-1.json pay-lab/selection-1.json
node cli.mjs refine pay-lab/state.json pay-lab/feedback-2.json pay-lab/selection-2.json
node cli.mjs refine pay-lab/state.json pay-lab/feedback-3.json pay-lab/selection-3.json
node cli.mjs eval pay-lab/state.json pay-lab/test.json H0 H1 H2
node cli.mjs rollback pay-lab/state.json H1
node cli.mjs screen pay-lab/state.json pay-lab/sheets.json
```

- **`screen`** 用活动版本筛一批付款单，给出 `decision`、`reason` 和触发决定的证据。
- **`refine`** 仅从该轮反馈提案，要求至少两条不同付款单的人工标注支持且没有矛盾反馈；一轮最多试一个规则。选择集必须净增且原来正确的题不能变错。这个实验按预先固定的门槛自动晋级到**本地策略**，不触发任何外部动作。
- **`eval`** 只读，不改变版本，不把测试样例传给 refiner。报告逐题结果和相邻指定版本的配对胜/负/平。要并列和 H0 对照可分别指定 `H0 H1`、`H0 H2`。
- **`state.json`** 保存冻结的 profile、活动指针、通过的规则版本和候选审计记录。`init` 不覆盖旧文件；别手改状态或并发运行多个写命令。回滚只改变活动版本。

## 3. 从合成数据换成自己的付款单

1. **配置 profile。** 例如 `{ "companies": ["ruishan", "jiangnan"], "subjects": ["经营费用-运费", "..."], "master": { "合成收款方": { "company": "ruishan", "bank": "测试银行…", "account": "0000…" } } }`。`companies` 是已接入的主体；改主体或科目口径要重新建基线，不要把它和策略更新混算。
2. **录入付款单。** `sheets.json` 是数组，每条形如 `{ "id": "pay-001", "sheetName": "1105 甲供应商 运费 ￥2810.00", "company": "ruishan", "payee": "甲供应商", "amount": 2810, "bank": "测试银行…", "account": "0000…", "subject": "经营费用-运费", "date": "2026-11-05", "contract": "" }`。缺字段的单子不要先删掉，交给 `screen` 判。
3. **先标标签，再看候选。** `feedback`、`selection`、`test` 都是数组，每条形如 `{ "sheet": { ... }, "expected": "review" }`。`accept` = 可提交审批，`review` = 有需确认的问题，`reject` = 不按付款单处理。拿至少两个不同付款单作为同类纠错，另留对照；近重复不要跨集合。程序只检查 ID，不能检测内容近重复。
4. **按错例写验证。** 如果新规则是「收款人不在主数据先确认」，验证集至少要有一条未知收款人和一条主数据内收款人。盲测可把未知收款人与异常科目组合，但不要把盲测题贴给 refiner 或读了结果再改候选。
5. **人工决定下一步。** `review` 不是拒绝，而是要去问申请人或查主数据的具体问题。不要把这个规则筛选器当成付款审批或会计判定。

## 4. 它练到了哪些 RSI 概念？

| 概念 | 本实验的实现与边界 |
|---|---|
| 轨迹与外部反馈 | 初次筛选有版本、决定、理由和证据；纠错由人给，不靠模型给自己打分。 |
| 固定基础行为、迭代外部状态 | 固定主体/字段门槛、评分器和规则提案算法；只有已接受的规则列表跨进程继承。第二轮在 H1 上执行并提出 H2。 |
| 选择、预算与回归 | 每轮只试一个候选，按选择集晋级；错误规则与拒绝证据保留在审计记录里。 |
| 迁移与对照 | 留出集包含跨主体、规则组合和公司间付款；H1 冻结组用来衡量继续迭代的额外收益。演示夹具公开可读，不是真实未知数据。要证明迭代本身优于一次性归纳，还需同反馈、近似等预算的单次对照。 |
| RLM 与更强 RSI 主张 | 此版只是规则匹配，不是 RLM 的 REPL/递归子调用；也没有训练权重、修改 agent 源码或优化 refiner。 |

规则词表目前是 `payee_not_master`、`account_missing`、`subject_unknown`、`amount_mismatch`、`company_conflict`，都只能把 `accept` 转成 `review`，不能学习新的主体、修正漏判、补全字段或自动判定付款真伪。它是确定性学习实验，不依赖 LLM；不要用合成题成绩外推真实付款正确率。

## 5. 新输入格式的自适应实验

第二个实验让 Agent 学**怎么读新格式**：`formats.mjs` 从一份新银行流水的少量标注行里归纳「表头在哪、字段在哪列、日期/金额用什么变换」，并由余额链、合计和剔除口径判定是否晋级。

```sh
node cli.mjs format-demo
node --test format.test.mjs
node cli.mjs format-fixtures pay-formats
```

留出集按表家族分组：`A0 0/3 → A1 1/3 → A2 2/3`，未教学的 `bocom` 家族必须失败。一次用全部教学表归纳的对照也是 2/3：**这里没有显示迭代优于一次性归纳**。详见[新输入格式的适配器归纳实验](docs/format-adapter-induction.md)。

## 6. P1：真实输入的脱敏离线 replay

用 `extract_records.py` 解析两份真实版式的输入，按版式生成合成主体/账号/金额的夹具，再跑同一套适配器归纳。原件不提交、不进文档。

```sh
node cli.mjs p1-demo
node --test p1.test.mjs
```

extract 对账 `pass`（7 笔交易、付款合计 6260）；适配器留出从 `0/2 → 1/2 → 2/2`，回滚后新家族回到 `no_adapter`。见[P1 离线 replay](docs/p1-offline-replay.md)。

## 7. 双 Agent 交接 demo

`Payment Agent` 负责澄清与脱敏，`RSI Agent` 是 opencode 改进者角色；本阶段只在 rsi-agents 做离线 demo，不改 general-agents。6 个可枚举 `HandoffTrigger` 经 LLM triage（默认 mock）与 `confidence >= 0.7` 门槛后生成封闭 schema 的 `HandoffPackage`，再产出本地改进候选、评测与回滚报告。

```sh
node cli.mjs handoff-demo
node cli.mjs handoff-check <package.json>
node --test handoff.test.mjs
```

设计、schema 与边界见[交接设计](docs/handoff-triage.md)；术语见 `GLOSSARY.md`。

## 8. 从原型到 general-agents 付款 Agent

[付款 Agent 的 RSI 路线](docs/payment-agent-rsi.md) 说明了如何把这个有界闭环接回真实服务：先离线 replay 真实 intake 轨迹，再 shadow、灰度，最后才谈改进器自身的进化。它列出可改进面（规则 / 提示词 / 技能 / 代码 / 改进器）、必须守住的硬门槛（三主体、10 科目、去重、审批人白名单、决策回填、金额与收款人不被自动改）和每阶段的评测与回滚要求。**本仓库不修改 `general-agents`。**

## 9. 安全与 CI

本仓库**只接受脱敏后的合成信息**：不提交原始流水/付款表、真实主体、账号、单据号或凭据；规则见 [SECURITY.md](SECURITY.md)。`.github/workflows/security.yml` 在每次 push / PR 上运行 `tools/security-check.mjs` 与 `gitleaks`，拦截二进制业务文件、连续长数字串和疑似 secret，并重跑全部 RSI 测试；每周一还会扫描完整 Git 历史。仓库侧还需按 [SECURITY.md](SECURITY.md) 打开 Secret scanning、Push protection 和分支保护。

## 10. 网页分步学习

`web/` 是一个零依赖、只读的静态学习界面：8 步主线覆盖规则演化、格式适配、脱敏 replay 与 handoff；8 步进阶覆盖 `lab/` 四周八步，并明确标记未实跑的 Prime Agent 外部实验。数据来自 `web/data/` 中已提交的 Artifact Snapshot，不执行命令、不调用模型、不保存业务数据。

```sh
node tools/export-web-snapshots.mjs   # 显式刷新快照时使用
node tools/serve-web.mjs              # 默认 0.0.0.0:4327，局域网可访问；RSI_WEB_HOST=127.0.0.1 可收紧
node --test web.test.mjs
```

也可直接用浏览器打开 `web/index.html`。设计见 `docs/adr/0002-static-learning-web-ui.md`，术语见 `GLOSSARY.md`。

## 11. RSI 学习与评测资料

- [RSI 理论导读、核心论文与中文版核验](docs/rsi-papers/README.md)：先梳理「改了什么、是否保留、改进机制是否变强」这三层概念，再用这个原型检验具体假设。
- [RSI 四周学习路线](docs/rsi-learning-roadmap.md)：从固定评分器和基线开始，逐步练习反馈重试、RLM 对照、策略晋级和回滚；也收录了 Prime Agent、GEPA、SkillOpt 和 Awesome RSI 的选用建议。
- [Agent 与 RSI 评测实战](docs/agent-evaluation.md)：如何选 benchmark、拆分题集、写评分器并做配对 A/B；附一个不需要模型的评分器示例，以及如何把这些方法用到本仓库的付款 intake 实验。

建议先跑第 1 节的 `demo`、第 5 节的 `format-demo`、第 6 节的 `p1-demo` 与第 7 节的 `handoff-demo`，再读理论导读与评测指南设计自己的留出题。想按周练习或尝试外部工具时，再按四周路线练习。

### 四周实验分支

[实验手册](lab/README.md)用学习路线原有的合成日志串起八个练习点。每个分支是截至该周的累积快照：

| 分支 | 产物 |
|---|---|
| `rsi/week-1` | 确定性评分器、冻结 H0、逐题日志 |
| `rsi/week-2` | 同调用数反馈对照、上下文筛选和片段子调用 |
| `rsi/week-3` | 两轮策略评审与晋级、一次拒绝和可持久化回滚 |
| `rsi/week-4` | 留出评测、2×2 消融、作用域测试与 Prime Agent 补测说明 |
