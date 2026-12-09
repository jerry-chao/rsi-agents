# Payment Agent → RSI Agent 交接设计

本仓库是 `rsi-agents`，术语以根目录 `GLOSSARY.md` 为准。本文记录双 agent 系统的边界与 demo 层实现，不修改 `general-agents`。

## 决策摘要

1. **Payment Agent** 负责付款业务和申请人澄清；**RSI Agent** 是 opencode coding agent 角色，负责把已澄清的失败变成有界改进。
2. 当前阶段只在 `rsi-agents` 做离线 demo；`general-agents` 的代码和部署不改动，后续是否同步由用户单独决定。
3. Handoff 只发生在 **申请人澄清后仍失败**，且失败命中白名单 `HandoffTrigger`。
4. **Payment Agent 在出仓前脱敏**，RSI Agent 永远只看到封闭 schema 的 `HandoffPackage`。
5. LLM 在 demo 阶段只做 **triage**，输出 `{trigger, escalate, reason_code, confidence}`；不生成 patch、不执行代码、不部署。
6. handoff 门槛：白名单 trigger + `escalate=true` + `confidence >= 0.7`；失败关闭，确定性规则覆盖模型结论。

## HandoffTrigger v1

| Trigger | 含义 |
|---|---|
| `need_company_unresolved` | 澄清后仍无法识别付款主体 |
| `unsupported_company` | 主体明确但版式未接入 |
| `parse_error_allowlisted` | 解析错误码在白名单内，不是原始 reason 文本 |
| `not_payment_after_clarification` | 申请人确认是付款表，但系统仍未识别 |
| `decision_backfill_mismatch` | 审核意见或内容键匹配不到在途付款 |
| `format_schema_unknown` | 新格式无法归纳出通过校验的适配器 |

白名单外一律不 handoff。

## HandoffPackage v1

封闭 schema 字段：`schema_version`、`handoff_id`、`trigger`、`payment_agent_version`、`evaluator_version`、`shape`、`counts`、`clarification`、`error_code`、`triage`、`created_at`。

明确排除：原始 reason 文本、真实 sheet 名、收款人/账号、userid/chatid/botid、文件路径、原始工作簿。包只写 stdout 或 OS 临时目录，不进 Git，不跨会话留存。

## 评测

用独立夹具报告 accuracy、误升级率、误抑制率和 fail-closed 数；阈值 `0.7` 在跑评测前固定。mock triage 默认运行，可选真实模型端点只做同契约 smoke，不在本阶段宣称模型效果。

## 跑法

```sh
node cli.mjs handoff-demo
node cli.mjs handoff-check <package.json>
node --test handoff.test.mjs
```

demo 链：失败上下文 → 澄清记录 → 脱敏 → triage → `HandoffPackage` → `handoff-check` → 本地 improvement candidate → 本地 eval / rollback 报告。improvement candidate 是建议数据，不是可执行的 patch；不写回 `general-agents`。

## 后续边界

“rsi-agents 跑通完”定义为：6 类 trigger 均有脱敏夹具，demo 链完整，全部测试与安全 CI 通过。达到后是否同步 `general-agents` 由用户另行决定；届时仍走人工 PR、人工批准发布和 digest 回滚。
