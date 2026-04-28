# 贡献指南

LLMdex 的数据全部以 YAML 形式存在 `data/` 目录。校验由 CI 自动运行。

## 添加新模型

1. 复制模板：
   ```bash
   cp data/models/_template.yaml data/models/<your-slug>.yaml
   ```
2. 按 schema 填写所有字段。`_template.yaml` 中每个字段有注释。
3. 至少提供 2 条 `sources`，推荐：
   - `huggingface_config`（HF 仓 `config.json`）
   - `paper` 或 `official_blog`
4. 本地校验：
   ```bash
   pnpm validate
   ```
5. 提 PR。CI 会重新跑校验。

## 字段约定

- `slug`：小写、kebab-case，可含 `.`（如 `deepseek-v3.2`）
- `family`：模型家族（qwen / deepseek / kimi / glm / minimax / gemma / ...）
- `release_date`：YYYY-MM-DD
- `architecture.attention` ∈ `mha | gqa | mqa | mla | hybrid`
  - 选 `mla` 时必须填 `architecture.mla.*`
  - 选 `gqa` 时 `num_attention_heads % num_kv_heads === 0`
- `architecture.type` ∈ `dense | moe`
  - 选 `moe` 时必须填 `architecture.moe.*`
  - `num_experts_per_token <= num_experts`
- `params.embedding <= params.total`，`params.active <= params.total`

## 数字字面量

YAML 1.2 不支持 `_` 作为数字分隔符。请直接写 `27000000000` 而不是 `27_000_000_000`。

## 新 attention 变体（公式表外）

如果模型用了一种公式表（MHA/GQA/MQA/MLA/Hybrid）覆盖不了的 attention：

1. 设 `kv_cache.custom_attention_kind: "<your-name>"`
2. 至少填一个 `kv_cache.override_bytes_per_token_per_layer.<quant>` 数字
3. 填 `kv_cache.source` 与 `notes_*` 注明来源

## 添加新 GPU

类似流程，复制现有 `data/gpus/*.yaml` 改写。`form_factor` ∈ `sxm5 | sxm6 | pcie | superchip`。
