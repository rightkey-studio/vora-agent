# 群聊接话判断的实测（2026-12-26）

一次请求替群里每位伙伴判断要不要接话。用例和标准答案在 [cases.md](cases.md)（由 `sheet.mjs` 生成，用例改 `cases.mjs`），规则在 `rules.mjs`。用例、答案和规则出自同一个人，真实群聊会更乱。

| 快速模型 | 思考 | 规则 | 40 句 | 一次判断（中位） | 限流 |
|---|---|---|---|---|---|
| DeepSeek Flash（账号登录） | off | D | 39 句对，1 句返回的 JSON 不完整 | 约 1 秒 | 12 个并行没有碰到 |
| DeepSeek Flash（账号登录） | off | C | 35 对，3 错，2 句 JSON 不完整 | 0.9 秒 | 没有碰到 |
| DeepSeek Flash（账号登录） | low | C | 33 对，1 错，6 句 JSON 不完整 | 1.6 秒 | 没有碰到 |
| Gemini Helium | low | C | 全对 | 6.5 秒 | 12 个并行没有碰到 |
| GPT Terra | low | C | 全对（多次补跑才拿齐） | 3.8 秒 | 3 个并行时 12 条有 5 条被限流，约 1 分钟才回来 |
| GPT Luna | low | C | 25 对，7 错，8 句 JSON 不完整 | 3.2 秒 | 没有碰到 |

- 写规则时没有照着调的 12 句，DeepSeek Flash（D）和 Gemini Helium（C）各跑一轮，全对；“发出前再看一眼”的 8 句也都全对。
- Gemini Helium 替 20 位伙伴判断 13 句，全对，约 6～8 秒。
- 没拿到答案或 JSON 不完整的不计为“不接”。

运行：`EVAL_MODEL=helium node run.mjs dev d 1 out.json 40`；并行测试用 `load.mjs`。DeepSeek 要先临时启动一个 DSH，见 `models.mjs`。
