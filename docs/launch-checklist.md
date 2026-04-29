# LLMdex 上线前 / 重大数据修订核对清单

每次 MVP 上线 / 大批量数据修订时按此清单逐项过：

## 1. HF config 三方对照

对每个 `data/models/*.yaml`：
- 打开 `https://huggingface.co/<hf_repo>/blob/main/config.json`
- 对照 `architecture.{num_layers, hidden_size, num_attention_heads, num_kv_heads, vocab_size, max_position_embeddings}`
- 任意不一致 → 修正 YAML，commit "fix(data): correct <slug> num_layers from X to Y per HF config"

CI 已自动化此步：`pnpm cross-check`。launch 前必须本地跑一次让网络稳定（不依赖 CI 环境）。

## 2. KV per-token 双源验证

对每个模型，用至少 2 个独立来源核对 per-token KV bytes（FP16）：
- 来源 A：本站 derived（`pnpm derived` → `dist-data/derived.json` → `models[slug].kv_table[0].fp16_bytes`）
- 来源 B：论文公式手算 / vLLM `--max-model-len` 启动日志

记录到 `docs/verification_log.md`。差异 > 5% → 调查公式或 schema 字段；差异 < 5% → log 里记 "verified"。

## 3. 配方链接人工核对

打开 `pnpm dev`（或部署后 URL），逐个模型详情页 / 配方表，每条 SGLang ↗ 和 vLLM ↗ 点开：
- 确认页面在讲该模型而非 404 / 跳转
- 确认页面里写的命令行 / 配置近期还能跑（看 commit 时间）

发现失效 → 在 GitHub 提 `recipe-stale` issue 或直接修 YAML。

## 4. 权重 GB 校验

derived 出的 FP16 权重 GB vs HF 仓 safetensors 文件总大小（在 HF "Files and versions" 标签下可见各 .safetensors 大小）：

```
HF 总大小 = sum(safetensors 文件大小)
derived.json fp16 = totalWeightBytes(model, 'fp16')
比例 = derived / HF
```

误差 > ±5% → 调查 `params.total` 是否准确（embedding 是否被算重 / overhead ratio 是否合理）。

## 5. 冷启动可用性测试

3 个友好用户，不看任何文档：
- 任务 A：从首页找到 DeepSeek V3.2，回答 "在 H200 上需要几张卡"
- 任务 B：在 KV 计算器里调出 100K context 的 KV 占用
- 任务 C：用 Compare 页对比 Qwen 3.6 vs DeepSeek V3.2，说出哪个更省卡

每个任务计时；任意 > 2 分钟 → 改 UX。

---

复用范围：每次新增 / 重大修订模型，前 4 步必跑；重大 UI / 信息架构改动时第 5 步必跑。
