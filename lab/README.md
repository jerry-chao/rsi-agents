# RSI 四周实验：合成日志归因

这里按[学习路线](../docs/rsi-learning-roadmap.md)使用合成日志作为可判分任务。仓库根目录的求职 Agent 是同一闭环的另一应用，两者不混报分数。

## Week 1：评分器与冻结基线

从仓库根目录运行 `node --test lab/verifier.test.mjs` 与 `node lab/week1.mjs`。报告包含可见输入、H0、原始输出、判分、耗时和 token（不可用则为 `null`）。例如 `d1-1` 首答误选邻居请求的数据库证据，记为严重的 `cross_request`。mock 通过 3/6。评分器接受同请求的辅助 `503`，但不能用它代替根因。错误时区分执行失败、超时、结构异常和内容错判。

默认不联网。可选真实对照：设置 `RSI_MODEL_URL`（完整 Chat Completions 端点）和 `RSI_MODEL`（固定模型），`RSI_MODEL_KEY` 只通过环境提供；再执行同一命令。设置后会发送合成输入到指定端点，可能计费。此次只实跑了 mock。
