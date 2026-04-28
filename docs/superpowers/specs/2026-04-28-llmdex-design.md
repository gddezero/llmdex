# LLMdex · 设计文档

- 日期：2026-04-28
- 项目：LLMdex（大模型百科 + GPU 部署配方手册）
- 状态：Brainstorm 设计草案，待用户复审后交付 writing-plans 出实施计划

## 1. 项目目标与边界

LLMdex = LLM Index。**面向部署的**主流开源大模型 × NVIDIA 数据中心 GPU 配方手册（中英双语）。提供 KV cache 计算器、per-card 显存预算计算器、agent 多轮场景模拟器、GPU × 模型部署配方索引。

**定位与友站划界**：架构教育层面的内容（diagrams、设计史、from-scratch 实现）由 Sebastian Raschka 的 [LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/) 已经做得很好，本站不重做；每个模型卡 / 详情页头部直接外链到 Raschka 对应页面。LLMdex 专注 **部署侧** —— 显存预算、并行策略约束、官方配方索引、Agent 场景模拟，这些是 Raschka 不覆盖的。

### 1.1 受众（公开站，三层信息密度）

- 推理基础设施工程师 —— 看 per-card 显存预算、TP/EP/DP 约束、配方
- ML / 算法研究者 —— 看 attention 变体、MoE 配置、KV 公式细节
- 技术决策者 / 产品经理 —— 看卡片网格扫读、最低部署 GPU 数、官方配方链接

### 1.2 在做什么

- **客户端 KV / 显存计算器**：拖动 context length / batch / 量化位宽实时算
- **Per-card 显存预算计算器**：扣权重（受 TP/EP/DP 影响）、mem_util、运行时 overhead
- **Agent 多轮模拟器**：模拟 N 轮对话下的 KV 增长，含 prefix cache / 并发 / KV 量化
- **GPU × 模型部署配方索引**：覆盖 H100 80GB、H200 141GB、B200 180GB、GB200 192GB、GB300 279GB，MVP 配方 = 指向 sglang / vLLM 官方页面的引用链接 + 1 句话注释
- 收录模型的**计算所必需的硬规格字段**（参数、层数、attention 类型、MoE 配置等），但不重写架构叙述 / 不重做架构图（→ 外链 Raschka）

#### 架构字段 vs 架构教育（必须分清）

| 内容 | LLMdex 处理 |
|---|---|
| 架构 schema 字段（attention 类型 / num_layers / num_heads / MLA 子段 / MoE 子段 / params 等） | ✅ **站内保留**，是所有计算器的输入；详情页有 1 个紧凑"Specs"小区块用 5–10 行表格透明展示这些字段 |
| 架构叙述长文 | ❌ 不写，外链 Raschka |
| 架构图 / 流程图 | ❌ 不画，外链 Raschka |
| 设计历史 / 演化讨论 | ❌ 不写，外链 Raschka |
| from-scratch 实现代码 | ❌ 不写，外链 Raschka |

**关键决策**：删掉任何一个 schema 字段都会让相应模型在某些 GPU/quant/parallelism 组合下算不出 KV / 显存 / TP 上限。所以 schema 字段是**功能必需品**，不是"架构教育"，不可省略。

### 1.3 不做（YAGNI）

- 不收录闭源模型（GPT / Claude / Gemini 等）
- 不做训练相关计算（仅推理）
- 不做 AMD / Intel GPU
- 不做账号 / 收藏 / 评论 / 后端 API
- 不做实时 benchmark
- MVP 不在站内重写配方命令行 / 配置 JSON，只做引用
- **不重做架构教育**：每个模型详情页头部一个醒目的 "📖 Architecture deep-dive on llm-architecture-gallery →" 外链。模型 schema 不含 `description_md` 这类长叙述字段（i18n 仅保留 1 行 tagline）
- **不做架构 diff 工具**（Raschka 已有）；对比页只对比部署侧数字（KV / 权重 / 推荐部署）

### 1.4 MVP 模型集

Qwen 3.5 / 3.6、DeepSeek V3.2 / V4、Kimi K2.5 / K2.6、GLM 5 / 5.1、MiniMax M2.5 / M2.7、Gemma 4。共 11 个，覆盖 dense / GQA / MoE / MLA 全部主要架构变体。

### 1.5 GPU 集

5 个型号，每个有"默认部署单元"（计算器初始卡数）：

| Slug | 全名 | 单卡显存 | 默认部署单元 | 形态 |
|---|---|---:|---:|---|
| `h100-80gb` | NVIDIA H100 80GB MEGA | 80 GB | **8 卡** | SXM5，单节点 |
| `h200-141gb` | NVIDIA H200 141GB | 141 GB | **8 卡** | SXM5，单节点 |
| `b200-180gb` | NVIDIA B200 180GB | 180 GB | **8 卡** | SXM6，单节点 |
| `gb200-192gb` | NVIDIA GB200 192GB | 192 GB | **4 卡** | Grace+Blackwell superchip |
| `gb300-279gb` | NVIDIA GB300 279GB | 279 GB | **4 卡** | Grace+Blackwell Ultra superchip |

"默认部署单元"是计算器和首页"最低部署"列的默认假设；用户可在 UI 上调整为 1/2/4/8/16/32/64 等。

### 1.6 成功标准

1. 工程师在 30 秒内能找到「DeepSeek V3.2 在 H200 上最少几张卡能跑、推荐配方在哪」
2. 决策者能扫一眼卡片网格判断「应该买 8×H200 还是 16×B200」
3. 研究者能在详情页查到 attention 类型、MoE 路由配置、KV 公式或其覆盖来源

---

## 2. 信息架构

### 2.1 路由

```
/                              首页：模型卡片网格 + sticky 过滤/搜索栏
/models/<slug>/                模型详情：spec + KV 计算器 + Agent 模拟器 + 配方表
/gpus/                         GPU 索引页（5 张 GPU 卡片）
/gpus/<slug>/                  GPU 详情：规格 + 能跑哪些模型 + 反向配方表
/compare?models=a,b,c          对比页：横向对照 spec / KV / 推荐 GPU
/about                         站点说明、数据来源、贡献指南
/zh/...  /en/...               i18n 路由（默认 /zh/，/en/ 镜像）
```

### 2.2 全局 sticky 过滤栏

- 搜索框（fuzzy 匹配 model name / family / 别名）
- 多选 chips：系列（Qwen / DeepSeek / Kimi / GLM / MiniMax / Gemma）
- 参数量级（<10B / 10–100B / 100–500B / 500B+）
- Attention 类型（MHA / GQA / MQA / MLA / Hybrid）
- 是否 MoE
- 上下文长度（≥32K / ≥128K / ≥1M）

过滤纯客户端 + URL 同步（filter 状态写到 querystring，可分享、可书签）。

### 2.3 视觉风格

风格 D：卡片对比 + 详情下钻。首页是密集可对比的卡片网格（Wikipedia infobox 密度 + CPU-DB 对比能力），点开模型 → 长详情页内嵌计算器与配方。

---

## 3. 数据 Schema

数据全部以 YAML 存于 repo 的 `data/` 目录，CI 用 zod schema 校验。

### 3.1 模型 Schema

```yaml
slug: deepseek-v3.2
family: deepseek
display_name: DeepSeek V3.2
release_date: 2026-02-15
license: deepseek-license
hf_repo: deepseek-ai/DeepSeek-V3.2
homepage: https://deepseek.com/...

i18n:
  zh:
    tagline: 671B 参数 MoE，激活 37B，MLA 注意力
  en:
    tagline: 671B MoE with 37B active, using MLA attention

# 架构深度阅读外链（Raschka gallery 对应锚点）
external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#deepseek-v3
  hf_blog: ""
  paper: https://arxiv.org/abs/...

architecture:
  type: moe                       # dense | moe
  attention: mla                  # mha | gqa | mqa | mla | hybrid
  num_layers: 61
  hidden_size: 7168
  intermediate_size: 18432
  num_attention_heads: 128
  num_kv_heads: 128
  head_dim: 128
  vocab_size: 129280
  max_position_embeddings: 163840
  tie_word_embeddings: false

  mla:
    kv_lora_rank: 512
    qk_rope_head_dim: 64
    qk_nope_head_dim: 128
    v_head_dim: 128

  moe:
    num_experts: 256
    num_experts_per_token: 8
    num_shared_experts: 1
    expert_intermediate_size: 2048
    first_k_dense_replace: 3

params:
  total: 671_000_000_000
  active: 37_000_000_000
  embedding: 1_853_521_920

kv_cache:
  # 公式覆盖通道（应对模型特殊设计）
  override_bytes_per_token_per_layer:    # 可选；非 null 时绕过公式表
    fp16: null
    fp8:  null
    int4: null
  custom_attention_kind: null            # 可选；公式表里没有的新 attention
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null             # null = 走默认估算

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/.../deepseek-v3.html
    vllm_url:   https://docs.vllm.ai/.../deepseek-v3.html
    notes_zh: 推荐 8×H200 单节点，TP8+EP8
    notes_en: Recommended 8×H200 single-node, TP8+EP8
  - gpu: b200-180gb
    sglang_url: https://...
    vllm_url:   https://...
    notes_zh: 4×B200 起步，单节点
    notes_en: Starts at 4×B200 single-node
  - gpu: gb200-192gb
    sglang_url: https://...
    vllm_url:   https://...
    notes_zh: 4×GB200 superchip 即可
    notes_en: 4×GB200 superchip enough
  # h100-80gb / gb300-279gb 同上

sources:
  - kind: huggingface_config
    url: https://huggingface.co/deepseek-ai/DeepSeek-V3.2/blob/main/config.json
    fetched_at: 2026-04-20
  - kind: paper
    url: https://arxiv.org/abs/...
  - kind: official_blog
    url: https://deepseek.com/...
```

### 3.2 GPU Schema

```yaml
slug: h200-141gb
display_name: NVIDIA H200 141GB
form_factor: sxm5                  # sxm5 | sxm6 | pcie | superchip
release_date: 2024-Q4

memory:
  capacity_gb: 141
  type: HBM3e
  bandwidth_tb_s: 4.8

compute:
  fp16_tflops: 1979
  fp8_tflops: 3958
  fp4_tflops: null

interconnect:
  intra_node: nvlink-4              # 900 GB/s
  topology: nvl8                    # 8 GPUs per server, NVSwitch
  inter_node: infiniband-ndr

power_w: 700
typical_cluster_unit: 8             # 默认部署单元（卡数）

runtime_overhead_gb:
  vllm:    4.0
  sglang:  3.5
  trtllm:  5.0

i18n:
  zh:
    tagline: H100 升级版，141GB HBM3e，4.8 TB/s 带宽
  en:
    tagline: H100 successor with 141GB HBM3e and 4.8 TB/s bandwidth
```

**5 个 GPU YAML 文件 + `typical_cluster_unit`**（与 §1.5 表对应）：

| Slug | `memory.capacity_gb` | `typical_cluster_unit` | `form_factor` |
|---|---:|---:|---|
| `h100-80gb` | 80 | 8 | sxm5 |
| `h200-141gb` | 141 | 8 | sxm5 |
| `b200-180gb` | 180 | 8 | sxm6 |
| `gb200-192gb` | 192 | 4 | superchip |
| `gb300-279gb` | 279 | 4 | superchip |

GB200 / GB300 superchip 形态：`form_factor: superchip`，`memory.capacity_gb` 是单 Blackwell die 暴露给单进程的显存容量，`interconnect.intra_node` 用 `nvlink-c2c`（Grace↔Blackwell）+ `nvlink-5`（Blackwell↔Blackwell）。MVP 不建模整柜 NVL72 unified memory（72 chip 级互联超出本站 per-card 预算视角），如果未来要做留为 V2 schema 扩展。

### 3.3 KV Cache 公式（按 attention 类型分派）

实现位于 `src/lib/kv-formulas.ts`：

| attention | KV bytes / token / layer 公式 |
|---|---|
| `mha`  | `2 × num_heads × head_dim × bytes_per_elem` |
| `gqa`  | `2 × num_kv_heads × head_dim × bytes_per_elem` |
| `mqa`  | `2 × 1 × head_dim × bytes_per_elem` |
| `mla`  | `(kv_lora_rank + qk_rope_head_dim) × bytes_per_elem`（DeepSeek-V2 论文公式 41） |
| `hybrid` | 按层分别累计（如 Gemma 的 sliding window + global） |

总 KV = 公式 × `num_layers` × `seq_len` × `batch_size`，`bytes_per_elem` 由 KV 量化位宽决定。

判定优先级：
1. `kv_cache.override_bytes_per_token_per_layer.<quant>` 非 null → 用覆盖值
2. `kv_cache.custom_attention_kind` 非 null → 必须配合 override 使用
3. 否则按公式表分派

### 3.4 Per-token KV 表 + 标准 context 档位

每个模型详情页默认渲染一张静态预渲染表（页面打开就在，无需交互）：8 行（per-token + 1K / 10K / 50K / 100K / 200K / 500K / 1M）× 3 列（FP16 / FP8 / INT4）。表中数值由 build 时 `derived.ts` 按 3.3 公式渲染填入；下方 callout 标注若该模型走了 override 路径，显示 source 链接 + 一句话说明。

per-token 行排第一，作为模型"指纹数字"。表后挂 callout：若 schema 里有 override，显示 source 链接 + 一句话说明。单位自动按数量级换算（KB / MB / GB / TB），保留 1 位有效小数。

### 3.5 权重显存

`weight_bytes = total_params × bytes_per_elem(weight_quant) × (1 + activation_overhead_ratio)`，默认 `activation_overhead_ratio = 0.10`。MoE 时全量权重都要载入显存（即使每 token 只激活 k 个专家），EP 切分后每张卡承担 `weight_bytes / EP_degree`（具体按 3.6 拆分）。

### 3.6 Per-card 权重在并行策略下的占用

每张卡的权重占用按角色拆开：

```
                Dense                         MoE
─────────────────────────────────────────────────────────────────
Attention      W_attn / TP                   W_attn / TP
Embed/LMhead   W_embed / TP                  W_embed / TP
FFN (dense)    W_ffn / TP                    W_dense_ffn / TP   (前 K 层)
Expert FFN     —                             W_experts / EP / TP_within_expert
Shared expert  —                             W_shared / TP
Router         —                             ~negligible
```

约束（CI 校验 + 运行时即时校验）：

- `TP × EP × DP = world_size` 且 `world_size ≤ num_cards`
- `EP ≤ num_experts`
- `TP ≤ num_attention_heads`（GQA 时 `TP ≤ num_kv_heads`，MLA 单独处理）
- 当 `EP > 1` 时只对 MoE 模型有效

UI 上违反约束时显示红色提示 + 一句话解释。

### 3.7 Per-card KV 容量预算

```
per_card_kv_budget
  = gpu_mem_gb × mem_util            ← 显存利用率（vLLM/SGLang 的 --mem-fraction）
  - per_card_weight_bytes            ← 受 TP/EP/DP 影响（按 3.6）
  - per_card_activation_overhead     ← 按 2 × batch × seq × hidden × bytes 估
  - per_card_runtime_overhead        ← 来自 GPU schema runtime_overhead_gb
```

总集群 KV 容量 = `per_card_kv_budget × num_cards`。DP 不放大单卡 KV，但 batch / 并发 × DP 后总吞吐才放大；UI 必须讲清楚。

默认值：
- `mem_util` = 0.85（vLLM 默认；SGLang 默认 0.88）
- `runtime_overhead_gb` 由 GPU schema 提供，按当前选中框架取
- `activation_overhead` 按公式估，标"估算"

---

## 4. 交互组件设计

### 4.1 KV 计算器（模型详情页核心）

两种使用模式并存：

1. **静态档位表**（页面一打开就在）：1K–1M context × FP16/FP8/INT4，3×8 表
2. **交互预算计算器**：GPU / 卡数 / TP / EP / DP / mem_util / 权重量化 / KV 量化 全部可调，所有控件改动 → 即时重算

预算面板（结果区，紧凑布局）：

```
GPU      [H200 141GB ▾]   卡数   [8 ▾]
TP [4]  EP [2]  DP [1]   ✓ 约束满足
权重量化 [FP8 ▾]   KV 量化 [FP8 ▾]
mem_util [████████░░ 0.85]   show defaults

Per-card 显存预算
 总显存:        141.0 GB
 × mem_util:    119.9 GB
 - 权重/卡:      42.9 GB
 - 运行时/卡:     6.0 GB (overhead 估算)
 = KV 预算/卡:   71.0 GB

集群 KV 容量:   568 GB
≈ 可承载:
  • 单 session @ context = 4.2 M tok
  • 32 sessions @ 128K each
  • 1024 sessions @ 4K each
```

预设 chips（page header 上方）；具体默认值在 `data/presets/recipes-templates.yaml` 集中维护，支持按 GPU × 模型族覆盖：

- `Low Latency` → TP 拉满至 attention head 上限、batch=1、concurrent=1、prefix_cache=0
- `Balanced` → TP=节点内卡数（典型 8）、batch=8、concurrent=8、prefix_cache=50%
- `High Throughput` → TP=节点内卡数 / 2、DP 最大可用、batch 拉到接近 KV 预算上限、prefix_cache=80%

按下 chip = 一次性设置上述参数到所有控件，用户可继续微调。

**状态序列化**：所有控件状态写入 URL `?gpu=h200-141gb&tp=4&ep=2&dp=1&ctx=128000&wq=fp8&kvq=fp8&util=0.85`，可分享、可书签。

### 4.2 Agent 多轮模拟器（独立 tab）

详情页第 2 个 tab，与 KV 计算器共享所有 GPU / TP / EP / DP / quant / mem_util 状态。多出的 4 个旋钮：

- 轮数 N
- 每轮 input token（含 user prompt）
- 每轮 output token（含 tool 返回）
- Prefix cache 命中率（0–100%）
- 并发 sessions（concurrent）
- KV 量化（与 4.1 共享，已含）

KV 增长公式：

```
session_kv_at_round_i = per_token_kv ×
  Σ_{r=1..i} [ (1 - prefix_hit_rate) × prev_context  +  input_r + output_r ]
```

最终 = `session_kv_at_round_N × concurrent_sessions`，与 4.1 的 per-card KV 预算直接比较 → ✓/✗ 判断。

UI 含 KV 增长曲线（Recharts）+ "若 prefix cache 关闭 / 若并发降到 1" 的对比 callout，让用户秒懂哪个旋钮影响 OOM 概率最大。

### 4.3 模型对比页（/compare?models=a,b,c）

URL 驱动、最多 4 个模型、横向并列。**只对比部署侧硬数字**（KV per token / @128K KV / 权重 GB / 最低部署卡数 / 配方链接），不做架构维度对比 —— 那个用 [Raschka gallery 的 architecture diff tool](https://sebastianraschka.com/llm-architecture-gallery/) 即可。差异列高亮（同一行各列差异 > 阈值时背景色着色）。

### 4.4 全局过滤栏

放在所有列表页（首页 + GPU 详情页的"能跑哪些模型"区）顶部，sticky，URL 同步。

---

## 5. 数据校验、人工反馈、维护流程

### 5.1 三层数据校验

**第 1 层 · Schema 校验（CI 自动，PR 阶段）**

- `src/lib/schema.ts` 用 zod 定义 ModelSchema / GPUSchema
- 类型违反 → PR 红
- 同时跑约束自检：
  - `params.embedding ≤ params.total`
  - `num_attention_heads % num_kv_heads == 0`
  - MoE 时 `num_experts_per_token ≤ num_experts`
  - MLA 时必须有 `mla.*` 子段
  - URL 字段做 HEAD 探活（404 → 警告，不阻断）

**第 2 层 · Cross-source 数字交叉核对（半自动）**

`scripts/cross-check-hf.ts` 在 CI 跑，从 HF `config.json` 拉核心字段比对 YAML：

- `num_hidden_layers`、`hidden_size`、`num_attention_heads`、`num_key_value_heads`、`vocab_size`
- 任意不一致 → CI 红，附 diff
- MLA / MoE 等 HF config 没标准化字段的部分跳过自动核对，落到第 3 层

KV per-token 数字 + 权重 GB 作为 derived 字段写入 build artifact，PR 里以 "derived diff" 评论形式展示。

**第 3 层 · 上线后众包反馈**

详情页每张数字 / 卡片右上角有 🚩 → 触发反馈表单（见 5.2）。

### 5.2 人工反馈通道

入口 4 处：

1. 每张计算结果旁 🚩 → 模态框「这个数字看起来不对？」
2. 模型详情页底部固定按钮「报告问题 / 建议数据修正」
3. 配方表每行旁 🚩 → 「这个配方过期 / 不对了？」
4. 全局 footer "反馈" 链接

实现方式：

- 主路径 · GitHub Issues 预填模板：点 🚩 → 弹模态填三类字段（问题类型、当前快照自动填、可选正确值 + 来源链接 + 备注）→ 跳预填好的 GitHub Issue 创建页。Issue 自动打 label：`data-correction` / `recipe-stale` / `formula-mismatch` / `dead-link`
- 兜底 · Giscus 嵌评论区：详情页底部嵌入 GitHub Discussions 评论区，承接非结构化讨论（部署经验、版本变化等）

`scripts/triage-summary.ts` 月度跑一次，汇总未关闭反馈数量按模型 / GPU 分布，输出到 maintainer dashboard。

### 5.3 数据维护工作流（贡献者视角）

```
新模型发布
   ↓
1. fork repo
2. 复制 data/models/_template.yaml → data/models/<slug>.yaml
3. 填字段（必须含 sources[] 至少 2 条 + HF config link）
4. pnpm validate           ← 本地预跑
5. pnpm derived            ← 看 KV / 权重 derived 数字是否合理
6. 提 PR
   ↓
CI: schema + cross-source HF 比对 + link check + derived diff comment
   ↓
maintainer review (重点看 sources 可信度、MLA/MoE 字段)
   ↓
merge → Cloudflare Pages 自动部署
```

`_template.yaml` 含详细注释，每字段一行解释 + 示例值。

### 5.4 上线前全量核对（launch-checklist）

MVP 11 个模型必跑：

1. 对每个模型逐个开 HF 仓 `config.json` 三方对照（人 + CI）
2. 对 KV per-token 数字，用至少 2 个独立来源验证（论文公式 + 推理框架日志） → 写入 `verification_log.md`
3. 对每条 sglang / vLLM 配方链接，人工点开确认页面在讲该模型而不是 404 / 跳转
4. derived 出的"FP16 权重 GB" vs HF 仓 `safetensors` 文件总大小比对 ±5% 内
5. 三个友好用户冷启动测试：在不看任何文档情况下能否从首页找到指定模型 + 看懂 KV 计算

固化为 `docs/launch-checklist.md`，每次新增 / 重大修订模型时复用前 4 步。

---

## 6. 技术栈与目录结构

### 6.1 技术栈

```
框架:        Astro 5.x + React 19 islands
语言:        TypeScript (strict)
样式:        Tailwind CSS 4 + 设计 token 文件
内容:        YAML (data/) + MDX (about、首页文案)
i18n:        astro-i18n（zh 默认 / en 镜像）
图表:        Recharts (react island)
状态:        nanostores（URL ↔ store 同步）
校验:        zod (schema) + Vitest (单元测试)
反馈:        GitHub Issues 预填 (主) + Giscus (详情页底部)
托管:        Cloudflare Pages，GitHub Actions CI
包管理:      pnpm
Node:        ≥ 20
```

### 6.2 目录结构

```
llmdex/
├─ data/
│  ├─ models/                 # 11 × YAML
│  │  ├─ _template.yaml
│  │  └─ deepseek-v3.2.yaml
│  ├─ gpus/                   # 5 × YAML
│  └─ presets/
│     └─ recipes-templates.yaml  # low/balanced/high preset 默认参数
├─ src/
│  ├─ lib/
│  │  ├─ schema.ts
│  │  ├─ kv-formulas.ts
│  │  ├─ parallelism.ts
│  │  ├─ gpu-budget.ts
│  │  ├─ capacity.ts
│  │  ├─ agent-sim.ts
│  │  ├─ format.ts
│  │  └─ url-state.ts
│  ├─ components/             # Astro 静态组件
│  │  ├─ ModelCard.astro
│  │  ├─ FilterBar.astro
│  │  └─ KVTable.astro
│  ├─ islands/                # React 交互组件
│  │  ├─ KVCalculator.tsx
│  │  ├─ AgentSimulator.tsx
│  │  ├─ ComparePanel.tsx
│  │  └─ FeedbackButton.tsx
│  ├─ pages/
│  │  ├─ [lang]/index.astro
│  │  ├─ [lang]/models/[slug].astro
│  │  ├─ [lang]/gpus/index.astro
│  │  ├─ [lang]/gpus/[slug].astro
│  │  ├─ [lang]/compare.astro
│  │  └─ [lang]/about.mdx
│  └─ styles/tokens.css
├─ scripts/
│  ├─ validate.ts
│  ├─ derived.ts
│  ├─ cross-check-hf.ts
│  ├─ link-check.ts
│  └─ triage-summary.ts
├─ tests/
│  ├─ kv-formulas.test.ts
│  ├─ parallelism.test.ts
│  ├─ gpu-budget.test.ts
│  ├─ agent-sim.test.ts
│  └─ fixtures/
├─ docs/
│  ├─ launch-checklist.md
│  ├─ contributing.md
│  └─ superpowers/specs/
├─ .github/workflows/ci.yml
├─ astro.config.mjs
├─ tailwind.config.ts
└─ package.json
```

### 6.3 测试策略

按 superpowers TDD：纯函数 100% 覆盖。

- `kv-formulas.test.ts`：每种 attention × FP16/FP8/INT4，论文 / HF 公开数字对照
- `parallelism.test.ts`：典型组合 + 所有约束失败路径
- `gpu-budget.test.ts`：边界（mem_util=0.5、0.95；权重接近显存极限；OOM 临界）
- `agent-sim.test.ts`：prefix=0% / 100% / 50%，多 session，与手算对照
- `schema.test.ts`：fixture YAML 覆盖 dense / GQA / MoE / MLA / hybrid

`tests/fixtures/known-models.json` 存"金标数字"——每次代码改 KV 公式必须不破坏这些数字。

UI 不做 e2e；关键 island 用 React Testing Library 烟测；其余手测。

### 6.4 CI

```yaml
on: [push, pull_request]
jobs:
  ci:
    steps:
      - pnpm install --frozen-lockfile
      - pnpm typecheck
      - pnpm lint
      - pnpm validate
      - pnpm test
      - pnpm cross-check-hf      # 需 HF_TOKEN secret，无则降为 warning
      - pnpm link-check          # 404 警告不阻断
      - pnpm derived             # PR 评论 derived diff
      - pnpm build
```

---

## 7. 实现里程碑

5 阶段，最小 → 最完整，单人节奏 5–6 周：

- **M1 · 数据骨架 + schema（1 周内）**
  - repo 初始化、Astro 骨架
  - zod schemas + `validate.ts`
  - 1 个 dense 模型（Gemma 4）+ 1 个 MoE+MLA 模型（DeepSeek V3.2）YAML
  - 1 个 GPU（h200-141gb）YAML
  - CI 跑通 schema 校验

- **M2 · 核心 lib + 测试（1 周内）**
  - `kv-formulas` / `parallelism` / `gpu-budget` / `capacity` / `agent-sim` 全 TDD
  - `derived.ts` 能算出 per-token KV、权重、per-card 预算
  - 测试覆盖 ≥ 90%

- **M3 · 静态页面 + 静态 KV 表（1 周内）**
  - 首页、模型详情页、GPU 详情页、about
  - 静态 KV 档位表（1K–1M × 量化）渲染
  - 全局过滤栏（静态 island）
  - i18n 双语骨架（中文先全填，英文先 stub）

- **M4 · 交互 island + Agent 模拟器（1–2 周）**
  - `KVCalculator` island
  - `AgentSimulator` island
  - `ComparePanel` island
  - URL ↔ state 同步
  - 反馈 🚩 + 预填 Issue 流程

- **M5 · 全量数据 + 上线前核对（1 周）**
  - 补齐其余 9 个模型 + 4 个 GPU YAML
  - HF cross-check 全跑通
  - launch-checklist 5 步逐项过
  - Giscus 接入
  - Cloudflare Pages 部署 + 自定义域名（如有）

---

## 8. 与友站的关系

**Raschka's [LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/)**：架构教育的事实标准，覆盖 68+ 模型架构图 / config / from-scratch 实现。LLMdex 不重做架构**教育内容**（叙述、图、历史、实现代码），但保留架构 **schema 字段**（计算器必需输入，详情页有紧凑 Specs 区块展示）：

- 每个模型详情页头部固定一个 callout 外链到 Raschka 对应模型锚点（"📖 想看架构图、设计史、from-scratch 实现 → Raschka's gallery"）
- about 页正面致谢 Raschka，明确分工："Raschka for architecture, LLMdex for deployment"
- 数据 schema 中 `external_links.raschka_gallery` 字段，CI 校验链接有效

这个分工让 LLMdex MVP 可以不写任何"模型介绍"长文，集中精力做 Raschka 没做的部署侧工具。

## 9. 开放问题（实现阶段再定）

- 自定义域名（如 llmdex.org / llmdex.dev / 其它）
- 是否要 RSS / atom feed（追新模型用）
- maintainer dashboard 形态（README badge 还是 about 页 widget）
- 是否要在未来扩展 NVL72 / NVL36 整柜 unified memory 视角（当前 MVP 按 per-chip 预算建模，4 卡 GB200/GB300 = 4 个独立 per-chip 预算累加）
- 是否邀请 Raschka 在他的 gallery 加上反向链接（双向友链）
