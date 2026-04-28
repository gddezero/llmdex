# LLMdex 上线前 / 重大数据修订核对清单

每次 MVP 上线 / 大批量数据修订时按此清单逐项过：

- [ ] **HF config 三方对照**：每个模型逐个开 HF 仓 `config.json`，与 YAML 中 `architecture.*` 核对（人 + CI）
- [ ] **KV per-token 双源验证**：用至少 2 个独立来源（论文公式 / 推理框架日志）核对 KV per-token 字节数，写入 `verification_log.md`
- [ ] **配方链接人工核对**：每条 sglang / vLLM 配方链接打开确认页面在讲该模型而不是 404 / 跳转
- [ ] **权重 GB 校验**：derived 出的 FP16 权重 GB vs HF 仓 safetensors 文件总大小，比对在 ±5% 内
- [ ] **冷启动可用性测试**：3 个友好用户，不看任何文档，能否从首页找到指定模型 + 看懂 KV 计算

复用范围：每次新增 / 重大修订模型，前 4 步必跑；重大 UI / 信息架构改动时第 5 步必跑。
