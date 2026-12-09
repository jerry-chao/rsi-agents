# 新输入格式的适配器归纳实验

这个实验回答一个具体问题：**来了一份没见过格式的银行流水，付款 Agent 能不能从少量标注里学会怎么读它？** 它是 [付款 Agent RSI 路线](payment-agent-rsi.md) 里 P1（离线 replay）的可判分原型，**不修改 `general-agents`**。

## 1. 与第一个实验的区别

| 实验 | 任务 | 可改进的东西 | 不变量 |
|---|---|---|---|
| `agent.mjs` | 一张付款单判 `accept / review / reject` | 有界规则（`payee_not_master` 等） | 主体门槛、字段完整性、内容键去重 |
| `formats.mjs` | 一份新表格式的 cell dump → 付款记录 | 适配器（表头定位、字段列号、日期/金额变换） | 余额链、合计、剔除口径、字段对账 |

前者学「怎么判断一张单子」，后者学「怎么把新格式读成同一套结构」。两者共用同一套晋级逻辑：**提案只看反馈，晋级只看选择集，盲测只在冻结版本上跑，回滚不删除历史。**

## 2. 适配器长什么样

```json
{
  "headerRow": 1,
  "fields": { "date": 0, "amount": 1, "payee": 3, "summary": 4, "balance": 2 },
  "transforms": { "date": "compact", "amount": "negative", "payee": "plain", "summary": "plain", "balance": "plain" }
}
```

- `fields` 是列号，字段名与 `general-agents` 输出付款记录用到的字段对齐。
- `transforms` 目前有 `date: plain|compact|compact_time` 和 `amount: plain|negative`，对应同语义的不同物理表示。
- `fields.credit` 可选：银行 A/B 把借方与贷方分成两列；负金额表示付款的格式不需要它。余额链按 `amount - credit` 检查，列选错会直接失败。
- `headerRow` 留在候选里作来源记录，但**解析时不直接用**：真正的数据起点由「哪一行所有映射列都能成功变换」确定。这样同一家族的新导出多了标题行、表头换了名字，适配器仍然能用。

适配器只是**数据**。它必须过验证器才能晋级，且只能决定如何解析，不能决定这笔钱是否该付。

## 3. 归纳器怎么工作

`induceAdapters` 暴力搜索「候选表头 + 每字段列号 + 变换」的组合：

1. 枚举表头行，把后续非空行与标注行按顺序对齐；
2. 对每个字段尝试所有变换，只有**所有标注行都一致命中**的列才保留；
3. 多个候选按表头行靠前、变换更简单（`plain` 优先于 `negative/compact`）排序；
4. 逐个交给验证器，**只有 `status === 'pass'` 的候选才会被提案**。

归纳只看 `rows` 标注；判分只看 `expectedPay` 和 `summary`。把标注删掉再判分，结果不变（`format.test.mjs` 里的专门断言），所以候选不能靠复读标签过关。

## 4. 验证器是硬门槛

`gradeFormat` 独立于归纳器，检查：

- **余额链**：逐笔 `|上笔余额 - 本笔余额|` 与本笔金额差 < 0.005；列选错会直接 `balance_chain_failed`。
- **支付方向**：余额减少算付款，增加算收款；只把付款行与答案对账。
- **剔除口径**：手续费/服务费/网银费等归 `fee`，缴税/税款/税费归 `tax`；未解释的减少不会漏成付款。
- **字段对账**：日期、金额、收款人、摘要逐格一致。
- **合计与期末**：`pay / fee / tax / receive / closing` 全对得上。

任何一环失败就是失败关闭（`balance_chain_failed`、`field_mismatch`、`total_mismatch` 等），不会「猜一个近似映射继续跑」。这是把它接到付款业务上的前提。

## 5. 跑法

```sh
node cli.mjs format-demo
node --test format.test.mjs
node cli.mjs format-fixtures pay-formats   # 导出 7 个脱敏夹具到新目录
```

`format-demo` 的三层结果：

| 版本 | 学到的适配器 | 留出集 |
|---|---|---|
| A0 | 无 | 0/3 |
| A1 | ccb | 1/3（ccb 通过） |
| A2 | ccb + icbc | 2/3（ccb、icbc 通过） |
| one-shot 对照 | 一次性从两份教学表归纳 ccb + icbc | 也是 2/3 |

`bocom`（银行 C 样式）从未被教学，所有版本都必须失败；它是留给下一轮归纳的留出空间，不应被当成当前能力。**one-shot 对照是诚实结论**：这两份教学表已经足以一次性归纳，迭代本身没有显示额外优势。要检验「归纳器越用越强」，需要更多新家族以及新归纳器的配对对照，见第 7 节。

## 6. 为什么这不是改代码

- 候选输出是一个 JSON 适配器，不是 `payment_intake.ts` 的 patch。
- 归纳结果需要先在选择集上净增且零回归才成为新版本。
- 版本里的适配器集合可以被 `adapterRollback` 整体切回旧集合。
- 失败时系统停在 `no_adapter` / 错误状态，等人工介入，不会退化到猜测。

这与 [付款 Agent RSI 路线](payment-agent-rsi.md) 的边界一致：解析层的变化可以自动化，金额/收款人/主体/科目与审批结论仍由现有链路决定。

## 7. 下一步

- **接真实 dump**：把 `general-agents` 的 `xls-ledger/dump.py` 输出脱敏后转成同一 cell matrix 契约，走离线 replay，不碰生产。
- **扩候选空间**：列选择之外加入多表头、单位换算、`debit/credit` 双列、凭证号行等变换；每加一个变换都要补对应的不变量与反例。
- **改进器自身的进化**：固定起始教学集、候选预算和最终盲测，配对比较旧归纳器与新归纳器在**未见过的家族**上提出正确适配器的概率。那是 P4，不是当前代码能给出的结论。
