# LLMdex 数据校验日志

每次跑 launch-checklist 第 2 步（KV per-token 双源验证）时填入。

## 11 模型 KV per-token (FP16) 双源对照

| Slug | 来源 A: derived | 来源 B: 论文/日志 | 差异 | 状态 | 校验日期 |
|---|---:|---:|---:|---|---|
| deepseek-v3.2 | 70272 B | 70272 B (DeepSeek-V2 论文公式 41) | 0% | verified | 2026-04-29 |
| deepseek-v4 | _填_ | _填_ | _%_ | TBD | TBD |
| gemma-4-27b | 507904 B | 507904 B (HF config GQA 公式) | 0% | verified | 2026-04-29 |
| glm-5-9b | _填_ | _填_ | _%_ | TBD | TBD |
| glm-5.1-32b | _填_ | _填_ | _%_ | TBD | TBD |
| kimi-k2.5 | _填_ | _填_ | _%_ | TBD | TBD |
| kimi-k2.6 | _填_ | _填_ | _%_ | TBD | TBD |
| minimax-m2.5 | _填_ | _填_ | _%_ | TBD | TBD |
| minimax-m2.7 | _填_ | _填_ | _%_ | TBD | TBD |
| qwen-3.5-32b | _填_ | _填_ | _%_ | TBD | TBD |
| qwen-3.6 | _填_ | _填_ | _%_ | TBD | TBD |

填写规则：
- 来源 A：`pnpm derived` 后从 `dist-data/derived.json` 抄
- 来源 B：手算或框架日志
- 差异 > 5% → 调查
- 状态：`verified` / `under-investigation` / `pending`
