# 安全与脱敏要求

本仓库是付款 Agent 的 RSI 实验床。**任何原始数据、真实主体、账号或凭据都不得进入本仓库、提交、Issue、PR、日志或 CI 产物。** 这条要求优先于演示方便。

## 硬规则

1. **不提交原始业务文件。** `.xls/.xlsx/.xlsb/.xlsm/.csv/.pdf/.png/.jpg/.jpeg/.gif/.webp`、签名图、银行回单、原始流水和导出的付款通知单都不得加入 Git。原始文件只留在本地工作目录，已被 `.gitignore` 排除；用完后删除。
2. **只使用合成夹具。** 代码、测试、文档、commit message、PR 描述中的收款人、付款主体、银行名称、账号、合同号/流水号、金额和日期都必须是合成占位符（例如 `甲供应商`、`测试银行甲`、`0000 1000 2000 3001`、`SAMPLE-A1`）。
3. **真实数据先脱敏再进入实验。** 必须保留版式/字段语义时，只复制列序、表头文字、日期编码和借贷方向；主体名称、账号、金额、单据号全部替换。映射表留在本机，不进仓库。
4. **凭据零容忍。** WeCom BotID/Secret、AES key、API key、token、密码、私钥、`.env` 值不得写入任何文件、提交或日志。配置只通过环境变量或部署 Secret 提供。
5. **CI 必须阻断违规。** `.github/workflows/security.yml` 每次 push/PR 运行 `node tools/security-check.mjs`（自研的业务脱敏规则）与 `gitleaks`（行业通用 secret 扫描 + 自定义 `.gitleaks.toml` 规则）；每周一还做一次全历史定时扫描。发现二进制业务文件、连续长数字串、私钥或疑似 secret 赋值时失败。本地提交前应运行同一命令。
6. **不把真实系统接入实验。** 本仓库不连接生产 WeCom、不读真实 `PAYMENT_MASTER`、不发审批表、不调用生产接口。P2 shadow / 灰度需要单独评审和授权。
7. **泄漏处理。** 一旦误提交真实信息：立即报告，撤销/强推覆盖提交（与协作者协调），在本地清理文件，并检查远端缓存、PR 和 CI 产物；不要在 Issue/PR 中粘贴敏感原文来描述事故。

## 脱敏清单

| 字段 | 允许 | 禁止 |
|---|---|---|
| 主体/收款人 | `甲供应商`、`主体甲`、`主体乙` 等明确合成名 | 真实公司全称、分公司名 |
| 银行/账号 | `测试银行甲`、`0000 1000 2000 3001` | 真实银行支行、真实卡号/流水号（含分组写法） |
| 金额/日期 | `2810`、`2026-11-05` 等合成值 | 从原件抄来的金额/日期组合 |
| 单据号 | `SAMPLE-A1`、`SN-20261106-3000` | 真实凭证号、回单编号、合同号 |
| 表结构 | 列数、列序、header 行、日期编码、借贷分列 | 原始单元格内容 |

## CI 与行业工具的边界

- **自研检查**：业务范围（原始工作簿扩展名、连续长数字、合成主体约束）由 `tools/security-check.mjs` 覆盖；它扫描 Git 跟踪文件，不会读取本地被忽略的原始工作簿。
- **gitleaks**：泄露 Key 的扫描器，配置见 `.gitleaks.toml`，开启默认规则并追加业务规则；workflow 使用 `fetch-depth: 0` 扫完整历史。
- **局域网静态服务**：`tools/serve-web.mjs` 默认监听 `0.0.0.0:4327`，便于同一网络访问。它只提供 `web/` 下的只读静态文件，没有鉴权、上传、API、写文件或命令执行；页面只包含已提交合成快照。不要把数据目录换成真实业务文件，也不要在公网暴露该端口；需要本机独用时设置 `RSI_WEB_HOST=127.0.0.1`。若本机启用了 UFW 且要从其他局域网设备访问，只放行 LAN 网段：
  ```sh
  sudo ufw allow from 192.168.0.0/16 to any port 4327 proto tcp comment 'rsi-learning-web lan'
  ```
  不要使用 `ufw allow 4327/tcp`（那会开放给任意来源）。
- **GitHub 原生能力（需仓库管理员手动开启）**：在 `Settings → Code security and analysis` 启用 **Secret scanning** 与 **Push protection**；分支保护要求 `verify` 和 `gitleaks` 两个 status check 通过后才允许合并。若仓库转入组织，`gitleaks-action` 可能需要配置 `GITLEAKS_LICENSE` Secret。
- **没有做到**：持续运行时监控、自动撤销已泄露凭据、依赖漏洞扫描（Dependabot/OSV）和 SAST；这些需要另行启用。

## 本地检查

```sh
node tools/security-check.mjs
node --test agent.test.mjs format.test.mjs p1.test.mjs handoff.test.mjs web.test.mjs lab/*.test.mjs
# 如果本机安装了 gitleaks：gitleaks detect --source . --config .gitleaks.toml --redact
```

CI 使用同一检查；它扫描 Git 跟踪的文件，不扫描本地被忽略的原始工作簿。

## 责任边界

`general-agents` 提供业务 skill 与 `extract_records.py`，但本仓库只引用其只读接口，不复制真实资产。`p1-demo` 在 OS 临时目录生成合成工作簿，调用 extract 后即结束；不会把结果写回仓库。
