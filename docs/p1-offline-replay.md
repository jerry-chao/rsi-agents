# P1：两份真实输入的脱敏离线 replay

这一步把 [P1 计划](payment-agent-rsi.md) 从合成表推进到真实版式：**用 `extract_records.py` 解析原件，只把版式与字段语义带到实验里，主体/账号/金额/流水号全部换成合成值。**

## 1. 原始输入与工具

| 原件 | 真实版式（只记录结构） | 实验用途 |
|---|---|---|
| 银行 A 的 `.xls` 原件 | 38 列，header 在第 0 行，日期为紧凑时间 `YYYYMMDD HH:MM:SS`，借方/贷方分列 | A 家族 |
| 银行 B 的 `.xlsx` 原件 | 36 列，前面有 metadata，header 在第 12 行，交易日为标准日期，借方/贷方分列 | B 家族 |

解析只用 `general-agents/skills/payment-notice/scripts/extract_records.py`（只读，不修改那个仓库）。原件留在工作目录，已被 `.gitignore` 排除，不进 Git、不进夹具、不进文档中的任何具体值。

## 2. 脱敏规则

`p1-fixtures.mjs` 保留：列数、列序、表头文字、表头所在行、日期编码、借方/贷方分离、手续费/收款行的存在、余额递推契约。

替换掉：主体名称、银行名称、账号、流水号、金额。`extract_records.py` 对脱敏工作簿的解析结果冻结在 `p1ExtractExpected`：

- 3 笔付款、2 笔收款、2 笔手续费、0 笔缴税，合计付款 6260；
- 每条付款只校验 `date / direction / amount / payee / summary / subject`；
- `bank / account / doc_no` 不参与判分，因为刻意没有连真实主数据。

这是一份**结构真实、内容合成**的夹具，不是原数据的脱敏副本：看不到任何真实收款方、账号或金额。

## 3. 为什么金额列要多一条 `credit`

`extract_records.py` 的真值来自两列：借方是付款金额，贷方是收款金额。原先 `formats.mjs` 只认一列 `amount`，无法表示贷方行，所以归纳失败。现在适配器支持可选的 `credit` 列：

- 借方/贷方分列的格式（CCB、CMB）归纳出 `fields.credit`；
- 负金额表示付款的格式（合成 icbc）仍然不需要 `credit`；
- 余额链检查 `prev - balance == amount - credit`，所以把两列调换也会触发 `balance_chain_failed`。

## 4. 跑法

```sh
node cli.mjs p1-demo
node --test p1.test.mjs
```

`p1-demo` 做三件事：

1. 在 OS 临时目录用 `tools/write_statement.py` 按夹具生成脱敏 `.xls` 和 `.xlsx`；
2. 调用 `extract_records.py` 解析，再用 `gradeExtract` 与冻结契约逐项对账；
3. 用同一批夹具跑适配器归纳、选择集晋级和留出评测。

Python 路径默认取相邻仓库的 `general-agents/skills/payment-notice/.deps/.venv/bin/python`，可用环境变量 `RSI_PYTHON` 覆盖。若未安装 `xlwt/openpyxl/xlrd`，只影响 `p1-demo`；纯 Node 测试不需要它们。

## 5. 结果

| 阶段 | 结果 |
|---|---|
| extract 对账 | `pass`：7 笔交易、3 付款 / 2 收款 / 2 手续费、付款合计 6260，记录的 6 个字段全匹配 |
| A0 适配器 | 无，留出 0/2 |
| A1 | 归纳出 CCB 适配器（header row 0、紧凑时间、借方/贷方列），留出 1/2 |
| A2 | 再归纳出 CMB 适配器（header row 12、标准日期、借方/贷方列），留出 2/2 |
| 回滚 | A2 → A1 后 CMB 回到 `no_adapter`，CCB 仍通过，历史保留 |

## 6. 边界与下一步

- 这只是 P1：**离线、只读、不连微信、不改 general-agents、不发审批表**。真实主体与真实主数据没有进入实验。
- 单次归纳的夹具只有几行，能证明版式契约跑通，不能证明覆盖率。下一步需要从更多真实导出（不同银行、月份和模板）扩样本，按银行/模板/月份分组切分。
- 要从 P1 进 P2 shadow，必须先把 `p1-fixtures.mjs` 的 cell matrix 契约接到 `xls-ledger/dump.py` 的输出，并在验证器里加轨迹约束（谁看到了标签、谁做了判分）。
