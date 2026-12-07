# RSI 四周实验：合成日志归因

这里按[学习路线](../docs/rsi-learning-roadmap.md)使用合成日志作为可判分任务。仓库根目录的求职 Agent 是同一闭环的另一应用，两者不混报分数。

## Week 1：评分器与冻结基线

从仓库根目录运行 `node --test lab/verifier.test.mjs` 与 `node lab/week1.mjs`。报告包含可见输入、H0、原始输出、判分、耗时和 token（不可用则为 `null`）。例如 `d1-1` 首答误选邻居请求的数据库证据，记为严重的 `cross_request`。mock 通过 3/6。评分器接受同请求的辅助 `503`，但不能用它代替根因。错误时区分执行失败、超时、结构异常和内容错判。

默认不联网。可选真实对照：设置 `RSI_MODEL_URL`（完整 Chat Completions 端点）和 `RSI_MODEL`（固定模型），`RSI_MODEL_KEY` 只通过环境提供；再执行同一命令。设置后会发送合成输入到指定端点，可能计费。此次只实跑了 mock。

## Week 2：任务内反思与上下文消融

运行 `node lab/week2.mjs`。相同首答，失败才重试一次；对照组也看首答但没有判分反馈。mock 首答 3/6、同调用数的对照 3/6、反馈组 6/6（救回 3 题）。这是任务内纠错，不会更新下一个会话。

上下文组用同样的最多两次调用上限：直接输入 3/7、程序筛选 6/7、筛选加片段子调用 7/7；实际调用分别 7、7、8 次。三组序列化请求大小为 2,987、2,647、3,076 字节（字节是本地代理指标，不是 token 或费用）。子调用只给父调用转交可核对的片段证据，未实现论文的 REPL 或任意递归。最后一题是刻意构造的切片边界，不代表生产分布。

## Week 3：两轮有界策略演化

先手写假设：两条以上串证据轨迹支持「先按目标请求过滤」。本地 refiner 从失败代码提议相同规则；第二轮只看 H1 在新开发题上的错误，再提议按时间戳选择最新根因。评估和批准是分开的命令；`round` 不带决策时只预览，不写状态。预先规定净增至少一题、不得退化、不得新增严重错误。第三轮手动提出忽略队列故障来验证门槛确实会拒绝坏候选。

```sh
node lab/week3.mjs init rsi-state.json
node lab/week3.mjs round rsi-state.json 1
node lab/week3.mjs round rsi-state.json 1 accept
node lab/week3.mjs round rsi-state.json 2 accept
node lab/week3.mjs round rsi-state.json 3 reject
node lab/week3.mjs show rsi-state.json H2
node lab/week3.mjs rollback rsi-state.json H1
```

用尚不存在的状态路径，不并发写入。实跑选择集第 1、2 轮分别由 1/3 到 3/3；第 3 轮由 2/2 到 1/2，`v3-1` 回归，未晋级。回滚后活动版本为 H1，H2 仍可单独加载。候选空间是冻结的文本规则表；既不是模型自由生成代码，也不验证 refiner 自身进化。
