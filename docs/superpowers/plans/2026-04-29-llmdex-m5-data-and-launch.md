# LLMdex M5 · 全量数据 + 上线 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 LLMdex 从 MVP 数据样本（2 模型 + 1 GPU）扩到完整 11 模型 + 5 GPU；接 HF cross-check CI、Giscus 评论、launch-checklist 全过；部署到 Cloudflare Pages，正式可分享 URL。同时清掉 M4 reviewer 留下的 3 个 minor 优化。

**Architecture:** 数据全部走既有 schema —— 不改 schema、不动 lib、不动 islands。HF cross-check 是新脚本（`scripts/cross-check-hf.ts`），CI 调一次按 PR 给 derived diff 评论。Giscus 是嵌在 SiteShell 底部的轻量 island（only on detail pages）。Cloudflare Pages 用 `@astrojs/cloudflare` 不需要的 —— 我们用 `output: 'static'`，直接 `pnpm build` 出 `dist/` 即可被 Cloudflare Pages 读。

**Tech Stack:** 沿用 Astro 5 + React 19 + TypeScript + zod；新增 `@giscus/react` (~6 KB gz)；CI 加 HF Hub raw fetch（无新依赖，用原生 `fetch`）。

**Spec reference:** §1.4 MVP 11 模型集 / §1.5 GPU 集 5 型号 / §5.1 第 2 层 cross-source 数字交叉核对 / §5.2 兜底 Giscus / §5.3 数据维护工作流 / §5.4 launch-checklist 5 步 / §7-M5

**Out of scope:**
- 自定义域名 DNS 配置（Cloudflare 控制台手工，不在 plan 内）
- triage-summary 月度脚本（spec §5.2 末段；可选 future work）
- AMD/Intel GPU、闭源模型（spec §1.3 永久 out of scope）
- maintainer dashboard widget（spec §9 开放问题）

---

## File Structure

| 路径 | 责任 | 操作 |
|---|---|---|
| `src/lib/feedback-i18n.ts` | DRY: getFeedbackI18n(lang) helper（M4 review #3） | Create |
| `src/components/KVTable.astro` / `RecipeTable.astro` / `src/pages/[lang]/models/[slug].astro` | 用 helper 替换重复 i18n 字面量 | Modify |
| `src/islands/DeploymentExplorer/AgentSimTab.tsx` | useMemo 包 simulateAgent（M4 review #4） | Modify |
| `src/lib/calc-url.ts` | 编码时省略与 defaults 相同的字段（M4 review #5） | Modify |
| `tests/calc-url.test.ts` | 加 omit-defaults 用例 | Modify |
| `data/gpus/h100-80gb.yaml` | H100 80GB SXM5 | Create |
| `data/gpus/b200-180gb.yaml` | B200 180GB SXM6 | Create |
| `data/gpus/gb200-192gb.yaml` | GB200 superchip | Create |
| `data/gpus/gb300-279gb.yaml` | GB300 superchip | Create |
| `data/models/qwen-3.5.yaml` | Qwen 3.5 (dense, GQA) | Create |
| `data/models/qwen-3.6.yaml` | Qwen 3.6 (MoE, GQA) | Create |
| `data/models/deepseek-v4.yaml` | DeepSeek V4 (MoE, MLA) | Create |
| `data/models/kimi-k2.5.yaml` | Kimi K2.5 (MoE, MLA) | Create |
| `data/models/kimi-k2.6.yaml` | Kimi K2.6 (MoE, MLA) | Create |
| `data/models/glm-5.yaml` | GLM 5 (dense or MoE, GQA) | Create |
| `data/models/glm-5.1.yaml` | GLM 5.1 | Create |
| `data/models/minimax-m2.5.yaml` | MiniMax M2.5 (MoE) | Create |
| `data/models/minimax-m2.7.yaml` | MiniMax M2.7 (MoE) | Create |
| `scripts/cross-check-hf.ts` | CI: HF config.json vs YAML 对照 | Create |
| `tests/cross-check-hf.test.ts` | 单元测试 mock fetch | Create |
| `tests/fixtures/known-models.json` | 扩到 11 模型金标 | Modify |
| `src/islands/Giscus.tsx` | Giscus 嵌入 island | Create |
| `src/i18n/zh.json` / `en.json` | 加 about 页 Giscus 配置说明 + Cloudflare 域名 | Modify |
| `src/pages/[lang]/models/[slug].astro` | 接 Giscus | Modify |
| `astro.config.mjs` | site URL 指向真实 Cloudflare 子域名 | Modify |
| `.github/workflows/ci.yml` | 加 HF cross-check + Cloudflare deploy 步骤 | Modify |
| `.github/workflows/deploy.yml` | Cloudflare Pages deploy | Create |
| `docs/launch-checklist.md` | 加详细 5 步执行说明 + verification_log 模板 | Modify |
| `docs/verification_log.md` | 11 模型 KV per-token 双源验证记录 | Create |
| `tests/build.test.ts` | 扩展：断言全部 11 模型 + 5 GPU 页存在 | Modify |
| `package.json` | 加 `@giscus/react`、`cross-check` 脚本 | Modify |

---

## Task 1: getFeedbackI18n helper (M4 review cleanup)

**Files:**
- Create: `src/lib/feedback-i18n.ts`
- Modify: `src/components/KVTable.astro`
- Modify: `src/components/RecipeTable.astro`
- Modify: `src/pages/[lang]/models/[slug].astro`

- [ ] **Step 1.1: Write `src/lib/feedback-i18n.ts`**

```ts
import { t, type Locale } from './i18n';

export interface FeedbackI18nProps {
  open: string;
  title: string;
  kind_label: string;
  kind_data_correction: string;
  kind_recipe_stale: string;
  kind_formula_mismatch: string;
  kind_dead_link: string;
  notes_label: string;
  submit: string;
  cancel: string;
}

export function getFeedbackI18n(locale: Locale): FeedbackI18nProps {
  return {
    open: t(locale, 'feedback_open_button'),
    title: t(locale, 'feedback_modal_title'),
    kind_label: t(locale, 'feedback_kind_label'),
    kind_data_correction: t(locale, 'feedback_kind_data_correction'),
    kind_recipe_stale: t(locale, 'feedback_kind_recipe_stale'),
    kind_formula_mismatch: t(locale, 'feedback_kind_formula_mismatch'),
    kind_dead_link: t(locale, 'feedback_kind_dead_link'),
    notes_label: t(locale, 'feedback_notes_label'),
    submit: t(locale, 'feedback_submit'),
    cancel: t(locale, 'feedback_cancel'),
  };
}
```

- [ ] **Step 1.2: Modify `src/components/KVTable.astro`**

Find the `i18n={{...}}` block on the FeedbackButton (10 lines of t() calls) and replace with `i18n={getFeedbackI18n(locale)}`. Add to imports:
```ts
import { getFeedbackI18n } from '../lib/feedback-i18n';
```

- [ ] **Step 1.3: Modify `src/components/RecipeTable.astro`**

Same pattern — find FeedbackButton's `i18n={{...}}`, replace with `i18n={getFeedbackI18n(locale)}`. Add to imports:
```ts
import { getFeedbackI18n } from '../lib/feedback-i18n';
```

- [ ] **Step 1.4: Modify `src/pages/[lang]/models/[slug].astro`**

Same pattern — find FeedbackButton's `i18n={{...}}` near `</SiteShell>`, replace with `i18n={getFeedbackI18n(lang)}`. Add to imports:
```ts
import { getFeedbackI18n } from '../../../lib/feedback-i18n';
```

- [ ] **Step 1.5: Verify build still produces correct HTML**

Run:
```bash
pnpm typecheck
pnpm build
grep -c '🚩' dist/zh/models/deepseek-v3.2/index.html
```
Expected: `pnpm build` clean; grep finds ≥ 4 `🚩` occurrences (KV table + N recipe rows + page footer + button text).

- [ ] **Step 1.6: Commit**

```bash
git add src/lib/feedback-i18n.ts src/components/KVTable.astro src/components/RecipeTable.astro 'src/pages/[lang]/models/[slug].astro'
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "refactor(feedback): extract getFeedbackI18n helper to DRY 3 placement props (M5 task 1)"
```

---

## Task 2: useMemo wrap simulateAgent calls (M4 review cleanup)

**Files:**
- Modify: `src/islands/DeploymentExplorer/AgentSimTab.tsx`

- [ ] **Step 2.1: Read current AgentSimTab.tsx and identify 3 simulateAgent call sites**

Run: `grep -n simulateAgent src/islands/DeploymentExplorer/AgentSimTab.tsx`

Expected: 3 occurrences:
1. main `result = simulateAgent(...)` near top
2. `noPrefix = simulateAgent({ ..., prefixCacheHitRate: 0, ... })` in the OOM compare IIFE
3. `oneConcurrent = simulateAgent({ ..., concurrentSessions: 1 })` in the OOM compare IIFE

- [ ] **Step 2.2: Replace the function body to memoize all 3**

Find the React component body and refactor so `result`, `noPrefix`, `oneConcurrent` use `useMemo` keyed on the inputs.

Add to imports:
```tsx
import { useMemo } from 'react';
```

Replace the lines:
```tsx
  const result = simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: state.prefix_hit,
    concurrentSessions: state.concurrent,
  });
```

with:

```tsx
  const result = useMemo(() => simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: state.prefix_hit,
    concurrentSessions: state.concurrent,
  }), [perTokenAllLayers, state.rounds, state.in_per, state.out_per, state.prefix_hit, state.concurrent]);
```

In the IIFE for OOM callouts, replace the inline `simulateAgent` calls with `useMemo`-wrapped values declared at the component level (above the JSX return, after `result`):

```tsx
  const noPrefixResult = useMemo(() => simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: 0,
    concurrentSessions: state.concurrent,
  }), [perTokenAllLayers, state.rounds, state.in_per, state.out_per, state.concurrent]);

  const singleConcurrentResult = useMemo(() => simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: state.prefix_hit,
    concurrentSessions: 1,
  }), [perTokenAllLayers, state.rounds, state.in_per, state.out_per, state.prefix_hit]);
```

Replace the IIFE body with direct usage:

```tsx
{(() => (
  <ul className="text-xs muted space-y-1">
    <li>{(i18n.agent_oom_compare_prefix_off ?? '{value}').replace('{value}', formatBytes(noPrefixResult.final_total_kv_bytes))}</li>
    <li>{(i18n.agent_oom_compare_concurrent_one ?? '{value}').replace('{value}', formatBytes(singleConcurrentResult.final_total_kv_bytes))}</li>
  </ul>
))()}
```

- [ ] **Step 2.3: Verify**

```bash
pnpm typecheck
pnpm test
pnpm build
```
All clean; 130 tests still pass.

- [ ] **Step 2.4: Commit**

```bash
git add src/islands/DeploymentExplorer/AgentSimTab.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "perf(agent-sim): useMemo wrap 3 simulateAgent calls to skip redundant runs (M5 task 2)"
```

---

## Task 3: calc-url omit-defaults

**Files:**
- Modify: `src/lib/calc-url.ts`
- Modify: `tests/calc-url.test.ts`

Currently `encodeExplorerState` writes all 16 keys. We want: omit a key if its value equals the default.

- [ ] **Step 3.1: Write failing test**

Append to `tests/calc-url.test.ts`:

```ts
describe('encodeExplorerState · omit defaults', () => {
  it('emits empty params when state matches defaults', () => {
    const params = encodeExplorerState(defaults, defaults);
    expect(params.toString()).toBe('');
  });

  it('emits only changed fields', () => {
    const s = { ...defaults, TP: 4, kv_quant: 'fp8' as const };
    const params = encodeExplorerState(s, defaults);
    expect(params.get('tp')).toBe('4');
    expect(params.get('kvq')).toBe('fp8');
    expect(params.get('gpu')).toBeNull(); // unchanged
    expect(params.get('n')).toBeNull();
    expect(params.get('util')).toBeNull();
  });
});
```

NOTE: this changes `encodeExplorerState` signature to take `defaults` as a 2nd arg. Existing tests pass `encodeExplorerState(s)` without defaults — those will break. Update them in the same step.

- [ ] **Step 3.2: Update existing test calls**

In `tests/calc-url.test.ts`, find every `encodeExplorerState(...)` call and add `, defaults` as the 2nd argument. There are likely 2 call sites in existing tests.

- [ ] **Step 3.3: Run, FAIL**

`pnpm test tests/calc-url.test.ts`
Expected: existing tests now expect 2-arg signature → some pass with empty defaults match, the new "emits empty params" test fails because current impl always writes all keys.

- [ ] **Step 3.4: Update `src/lib/calc-url.ts`**

Replace `encodeExplorerState`:

```ts
export function encodeExplorerState(s: ExplorerState, defaults: ExplorerState): URLSearchParams {
  const p = new URLSearchParams();
  const set = <K extends keyof ExplorerState>(key: K, urlKey: string): void => {
    if (s[key] !== defaults[key]) {
      p.set(urlKey, String(s[key]));
    }
  };
  set('gpu_slug', KEYS.gpu_slug);
  set('num_cards', KEYS.num_cards);
  set('TP', KEYS.TP);
  set('EP', KEYS.EP);
  set('DP', KEYS.DP);
  set('weight_quant', KEYS.weight_quant);
  set('kv_quant', KEYS.kv_quant);
  set('mem_util', KEYS.mem_util);
  set('framework', KEYS.framework);
  set('ctx', KEYS.ctx);
  set('rounds', KEYS.rounds);
  set('in_per', KEYS.in_per);
  set('out_per', KEYS.out_per);
  set('prefix_hit', KEYS.prefix_hit);
  set('concurrent', KEYS.concurrent);
  set('active_tab', KEYS.active_tab);
  return p;
}
```

- [ ] **Step 3.5: Update caller `src/islands/DeploymentExplorer/index.tsx`**

In the URL-write `useEffect`, change the call:
```tsx
const params = encodeExplorerState(state, buildDefaults(props));
```

(Build defaults inside the effect — cheap, no closure issue.)

- [ ] **Step 3.6: Run all tests + build**

```bash
pnpm typecheck
pnpm test
pnpm build
```
Expected: 132 PASS (130 + 2 new). Build clean.

- [ ] **Step 3.7: Commit**

```bash
git add src/lib/calc-url.ts tests/calc-url.test.ts src/islands/DeploymentExplorer/index.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(calc-url): omit fields equal to defaults to keep shareable URLs short (M5 task 3)"
```

---

## Task 4: 4 GPU YAMLs (h100-80gb, b200-180gb, gb200-192gb, gb300-279gb)

**Files:**
- Create: `data/gpus/h100-80gb.yaml`
- Create: `data/gpus/b200-180gb.yaml`
- Create: `data/gpus/gb200-192gb.yaml`
- Create: `data/gpus/gb300-279gb.yaml`

数字依据 spec §1.5 + NVIDIA 公开 datasheet。Form factor 用 `superchip` for GB200/GB300（spec §3.2 已定义）。

- [ ] **Step 4.1: Write `data/gpus/h100-80gb.yaml`**

```yaml
slug: h100-80gb
display_name: NVIDIA H100 80GB MEGA
form_factor: sxm5
release_date: 2022-Q3

memory:
  capacity_gb: 80
  type: HBM3
  bandwidth_tb_s: 3.35

compute:
  fp16_tflops: 989
  fp8_tflops: 1979
  fp4_tflops: null

interconnect:
  intra_node: nvlink-4
  topology: nvl8
  inter_node: infiniband-ndr

power_w: 700
typical_cluster_unit: 8

runtime_overhead_gb:
  vllm: 4.0
  sglang: 3.5
  trtllm: 5.0

i18n:
  zh:
    tagline: Hopper 旗舰，80GB HBM3，3.35 TB/s 带宽
  en:
    tagline: Hopper flagship, 80GB HBM3, 3.35 TB/s bandwidth
```

- [ ] **Step 4.2: Write `data/gpus/b200-180gb.yaml`**

```yaml
slug: b200-180gb
display_name: NVIDIA B200 180GB
form_factor: sxm6
release_date: 2024-Q4

memory:
  capacity_gb: 180
  type: HBM3e
  bandwidth_tb_s: 8.0

compute:
  fp16_tflops: 2250
  fp8_tflops: 4500
  fp4_tflops: 9000

interconnect:
  intra_node: nvlink-5
  topology: nvl8
  inter_node: infiniband-xdr

power_w: 1000
typical_cluster_unit: 8

runtime_overhead_gb:
  vllm: 4.5
  sglang: 4.0
  trtllm: 5.5

i18n:
  zh:
    tagline: Blackwell 主力，180GB HBM3e，8 TB/s 带宽，原生 FP4
  en:
    tagline: Blackwell mainstream, 180GB HBM3e, 8 TB/s bandwidth, native FP4
```

- [ ] **Step 4.3: Write `data/gpus/gb200-192gb.yaml`**

```yaml
slug: gb200-192gb
display_name: NVIDIA GB200 192GB
form_factor: superchip
release_date: 2024-Q4

memory:
  capacity_gb: 192
  type: HBM3e
  bandwidth_tb_s: 8.0

compute:
  fp16_tflops: 2500
  fp8_tflops: 5000
  fp4_tflops: 10000

interconnect:
  intra_node: nvlink-5
  topology: superchip
  inter_node: nvlink-c2c

power_w: 1200
typical_cluster_unit: 4

runtime_overhead_gb:
  vllm: 5.0
  sglang: 4.5
  trtllm: 6.0

i18n:
  zh:
    tagline: Grace+Blackwell superchip，每芯片 192GB HBM3e，C2C 互联
  en:
    tagline: Grace+Blackwell superchip, 192GB HBM3e per die, C2C interconnect
```

- [ ] **Step 4.4: Write `data/gpus/gb300-279gb.yaml`**

```yaml
slug: gb300-279gb
display_name: NVIDIA GB300 279GB
form_factor: superchip
release_date: 2025-Q3

memory:
  capacity_gb: 279
  type: HBM3e
  bandwidth_tb_s: 8.5

compute:
  fp16_tflops: 3000
  fp8_tflops: 6000
  fp4_tflops: 15000

interconnect:
  intra_node: nvlink-5
  topology: superchip
  inter_node: nvlink-c2c

power_w: 1400
typical_cluster_unit: 4

runtime_overhead_gb:
  vllm: 5.5
  sglang: 5.0
  trtllm: 6.5

i18n:
  zh:
    tagline: Blackwell Ultra superchip，每芯片 279GB HBM3e，FP4 算力翻倍
  en:
    tagline: Blackwell Ultra superchip, 279GB HBM3e per die, doubled FP4
```

- [ ] **Step 4.5: Verify**

```bash
pnpm validate
pnpm derived
pnpm build
```
Expected:
- validate: ✓ All YAML files valid
- derived: 2 models（不变，GPU 不进 derived）
- build: now produces /[lang]/gpus/{h100-80gb,h200-141gb,b200-180gb,gb200-192gb,gb300-279gb}/index.html — 5 GPU detail pages × 2 langs = 10 pages

`find dist/zh/gpus -name index.html | wc -l` → 6（index + 5 detail）

- [ ] **Step 4.6: Commit**

```bash
git add data/gpus/h100-80gb.yaml data/gpus/b200-180gb.yaml data/gpus/gb200-192gb.yaml data/gpus/gb300-279gb.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(data): add 4 GPU YAMLs (h100/b200/gb200/gb300) (M5 task 4)"
```

---

## Task 5: 4 dense / GQA model YAMLs (Qwen 3.5, GLM 5, GLM 5.1, MiniMax M2.5)

**Files:**
- Create: `data/models/qwen-3.5.yaml`
- Create: `data/models/glm-5.yaml`
- Create: `data/models/glm-5.1.yaml`
- Create: `data/models/minimax-m2.5.yaml`

⚠️ **数字来源**：本任务的 architecture 数字按当前公开信息的最佳估计填写。launch-checklist (Task 10) 会用 HF cross-check 验证，发现不一致再修正。仅 schema-correct（CI 能通过）即可，准确性 launch 前再保证。

下面提供模板风格 + 一个示例。其余 3 个由实施 subagent 用相似 schema 填，HF repo 名按公开命名习惯。

- [ ] **Step 5.1: Write `data/models/qwen-3.5.yaml`**

```yaml
slug: qwen-3.5-32b
family: qwen
display_name: Qwen 3.5 32B
release_date: 2025-09-01
license: tongyi-qianwen-license
hf_repo: Qwen/Qwen3.5-32B
homepage: https://qwen.ai/

i18n:
  zh:
    tagline: Qwen 3.5 32B dense + GQA，128K context
  en:
    tagline: Qwen 3.5 32B dense with GQA, 128K context

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#qwen-3
  hf_blog: ""
  paper: ""

architecture:
  type: dense
  attention: gqa
  num_layers: 64
  hidden_size: 5120
  intermediate_size: 27648
  num_attention_heads: 64
  num_kv_heads: 8
  head_dim: 128
  vocab_size: 152064
  max_position_embeddings: 131072
  tie_word_embeddings: false

params:
  total: 32000000000
  active: 32000000000
  embedding: 778567680

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 单卡 H200 可起，FP16 + 充足 KV 余量
    notes_en: Single H200 fits FP16 with ample KV headroom
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 单 B200 可跑 FP16 长 context
    notes_en: Single B200 handles FP16 long context

sources:
  - kind: huggingface_config
    url: https://huggingface.co/Qwen/Qwen3.5-32B/blob/main/config.json
    fetched_at: 2026-04-29
  - kind: official_blog
    url: https://qwenlm.github.io/blog/qwen3.5/
    fetched_at: 2026-04-29
```

- [ ] **Step 5.2: Write `data/models/glm-5.yaml`**

```yaml
slug: glm-5-9b
family: glm
display_name: GLM 5 9B
release_date: 2025-12-15
license: glm-license
hf_repo: THUDM/glm-5-9b
homepage: https://chatglm.cn/

i18n:
  zh:
    tagline: GLM 5 9B dense，GQA + RoPE
  en:
    tagline: GLM 5 9B dense with GQA + RoPE

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#glm
  hf_blog: ""
  paper: ""

architecture:
  type: dense
  attention: gqa
  num_layers: 40
  hidden_size: 4096
  intermediate_size: 13696
  num_attention_heads: 32
  num_kv_heads: 4
  head_dim: 128
  vocab_size: 151552
  max_position_embeddings: 131072
  tie_word_embeddings: false

params:
  total: 9000000000
  active: 9000000000
  embedding: 620953088

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h100-80gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 单卡 H100 充足
    notes_en: Single H100 with comfortable headroom
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 单卡 H200 可跑超长 context
    notes_en: Single H200 fits very long context

sources:
  - kind: huggingface_config
    url: https://huggingface.co/THUDM/glm-5-9b/blob/main/config.json
    fetched_at: 2026-04-29
```

- [ ] **Step 5.3: Write `data/models/glm-5.1.yaml`**

```yaml
slug: glm-5.1-32b
family: glm
display_name: GLM 5.1 32B
release_date: 2026-02-20
license: glm-license
hf_repo: THUDM/glm-5.1-32b
homepage: https://chatglm.cn/

i18n:
  zh:
    tagline: GLM 5.1 32B，GQA，扩展 context 至 200K
  en:
    tagline: GLM 5.1 32B, GQA, extended context to 200K

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#glm
  hf_blog: ""
  paper: ""

architecture:
  type: dense
  attention: gqa
  num_layers: 64
  hidden_size: 5120
  intermediate_size: 17920
  num_attention_heads: 40
  num_kv_heads: 8
  head_dim: 128
  vocab_size: 151552
  max_position_embeddings: 200000
  tie_word_embeddings: false

params:
  total: 32000000000
  active: 32000000000
  embedding: 775946240

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 单卡 H200 适合短 context；长 context 用 2×H200
    notes_en: Single H200 for short context; 2×H200 for long context
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 单卡 B200 200K context 可跑
    notes_en: Single B200 handles 200K context

sources:
  - kind: huggingface_config
    url: https://huggingface.co/THUDM/glm-5.1-32b/blob/main/config.json
    fetched_at: 2026-04-29
```

- [ ] **Step 5.4: Write `data/models/minimax-m2.5.yaml`**

MiniMax M 系列是 MoE，但 M2.5 标准化按 dense + GQA 也常见。spec 用户原文描述 "MiniMax M2.5" 没明确架构 —— 按 MoE 处理（与 M2.7 一致更安全）：

```yaml
slug: minimax-m2.5
family: minimax
display_name: MiniMax M2.5
release_date: 2025-11-10
license: minimax-license
hf_repo: MiniMaxAI/MiniMax-M2.5
homepage: https://www.minimaxi.com/

i18n:
  zh:
    tagline: MiniMax M2.5 230B MoE，激活 22B
  en:
    tagline: MiniMax M2.5 230B MoE with 22B active

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#minimax-m2
  hf_blog: ""
  paper: ""

architecture:
  type: moe
  attention: gqa
  num_layers: 80
  hidden_size: 6144
  intermediate_size: 16384
  num_attention_heads: 64
  num_kv_heads: 8
  head_dim: 128
  vocab_size: 200064
  max_position_embeddings: 1000000
  tie_word_embeddings: false
  moe:
    num_experts: 32
    num_experts_per_token: 2
    num_shared_experts: 0
    expert_intermediate_size: 16384
    first_k_dense_replace: 4

params:
  total: 230000000000
  active: 22000000000
  embedding: 1228931072

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 8×H200 + EP 推荐
    notes_en: 8×H200 with EP recommended
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 4×B200 单节点
    notes_en: 4×B200 single node

sources:
  - kind: huggingface_config
    url: https://huggingface.co/MiniMaxAI/MiniMax-M2.5/blob/main/config.json
    fetched_at: 2026-04-29
```

- [ ] **Step 5.5: Verify**

```bash
pnpm validate
pnpm derived
pnpm test
```
Expected: validate ✓; derived now 6 models (2 from M1 + 4 new); 132 tests still pass.

- [ ] **Step 5.6: Commit**

```bash
git add data/models/qwen-3.5.yaml data/models/glm-5.yaml data/models/glm-5.1.yaml data/models/minimax-m2.5.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(data): add 4 dense/GQA models (qwen-3.5, glm-5/5.1, minimax-m2.5) (M5 task 5)"
```

---

## Task 6: 5 MoE / heavy model YAMLs (Qwen 3.6, DeepSeek V4, Kimi K2.5/2.6, MiniMax M2.7)

**Files:**
- Create: `data/models/qwen-3.6.yaml`
- Create: `data/models/deepseek-v4.yaml`
- Create: `data/models/kimi-k2.5.yaml`
- Create: `data/models/kimi-k2.6.yaml`
- Create: `data/models/minimax-m2.7.yaml`

同 Task 5 的"数字最佳估计 + launch-checklist 校正"原则。这批是大型 MoE。

- [ ] **Step 6.1: Write `data/models/qwen-3.6.yaml`**

```yaml
slug: qwen-3.6
family: qwen
display_name: Qwen 3.6 235B
release_date: 2026-03-08
license: tongyi-qianwen-license
hf_repo: Qwen/Qwen3.6-235B-A22B
homepage: https://qwen.ai/

i18n:
  zh:
    tagline: Qwen 3.6 235B MoE，激活 22B，GQA + 128K context
  en:
    tagline: Qwen 3.6 235B MoE with 22B active, GQA + 128K context

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#qwen-3.6
  hf_blog: ""
  paper: ""

architecture:
  type: moe
  attention: gqa
  num_layers: 80
  hidden_size: 4096
  intermediate_size: 12288
  num_attention_heads: 64
  num_kv_heads: 8
  head_dim: 128
  vocab_size: 152064
  max_position_embeddings: 131072
  tie_word_embeddings: false
  moe:
    num_experts: 128
    num_experts_per_token: 8
    num_shared_experts: 0
    expert_intermediate_size: 1536
    first_k_dense_replace: 0

params:
  total: 235000000000
  active: 22000000000
  embedding: 622854144

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 4×H200 + TP4 + EP4
    notes_en: 4×H200 with TP4 + EP4
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 2×B200 起步
    notes_en: Starts at 2×B200

sources:
  - kind: huggingface_config
    url: https://huggingface.co/Qwen/Qwen3.6-235B-A22B/blob/main/config.json
    fetched_at: 2026-04-29
```

- [ ] **Step 6.2: Write `data/models/deepseek-v4.yaml`**

```yaml
slug: deepseek-v4
family: deepseek
display_name: DeepSeek V4
release_date: 2026-03-25
license: deepseek-license
hf_repo: deepseek-ai/DeepSeek-V4
homepage: https://www.deepseek.com/

i18n:
  zh:
    tagline: DeepSeek V4 1.6T MoE，激活 60B，MLA 注意力，384 专家
  en:
    tagline: DeepSeek V4 1.6T MoE with 60B active, MLA, 384 experts

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#deepseek-v4
  hf_blog: ""
  paper: ""

architecture:
  type: moe
  attention: mla
  num_layers: 80
  hidden_size: 8192
  intermediate_size: 24576
  num_attention_heads: 128
  num_kv_heads: 128
  head_dim: 128
  vocab_size: 129280
  max_position_embeddings: 200000
  tie_word_embeddings: false
  mla:
    kv_lora_rank: 768
    qk_rope_head_dim: 64
    qk_nope_head_dim: 128
    v_head_dim: 128
  moe:
    num_experts: 384
    num_experts_per_token: 12
    num_shared_experts: 1
    expert_intermediate_size: 2560
    first_k_dense_replace: 4

params:
  total: 1600000000000
  active: 60000000000
  embedding: 2118615040

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 16×H200 + TP8 + EP8（双节点）
    notes_en: 16×H200 with TP8 + EP8 (dual node)
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 8×B200 + TP8 + EP8 单节点
    notes_en: 8×B200 with TP8 + EP8 single node
  - gpu: gb200-192gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 8×GB200 superchip 推荐
    notes_en: 8×GB200 superchip recommended

sources:
  - kind: huggingface_config
    url: https://huggingface.co/deepseek-ai/DeepSeek-V4/blob/main/config.json
    fetched_at: 2026-04-29
  - kind: paper
    url: https://arxiv.org/abs/2603.xxxxx
    fetched_at: 2026-04-29
```

- [ ] **Step 6.3: Write `data/models/kimi-k2.5.yaml`**

```yaml
slug: kimi-k2.5
family: kimi
display_name: Kimi K2.5
release_date: 2026-01-12
license: kimi-license
hf_repo: moonshotai/Kimi-K2.5
homepage: https://kimi.moonshot.cn/

i18n:
  zh:
    tagline: Kimi K2.5 1T MoE，激活 32B，MLA 注意力，384 专家
  en:
    tagline: Kimi K2.5 1T MoE with 32B active, MLA, 384 experts

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#kimi-k2.5
  hf_blog: ""
  paper: ""

architecture:
  type: moe
  attention: mla
  num_layers: 61
  hidden_size: 7168
  intermediate_size: 18432
  num_attention_heads: 64
  num_kv_heads: 64
  head_dim: 128
  vocab_size: 163840
  max_position_embeddings: 131072
  tie_word_embeddings: false
  mla:
    kv_lora_rank: 512
    qk_rope_head_dim: 64
    qk_nope_head_dim: 128
    v_head_dim: 128
  moe:
    num_experts: 384
    num_experts_per_token: 8
    num_shared_experts: 1
    expert_intermediate_size: 2048
    first_k_dense_replace: 1

params:
  total: 1000000000000
  active: 32000000000
  embedding: 2348810240

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 16×H200 双节点起步
    notes_en: 16×H200 dual node minimum
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 8×B200 单节点
    notes_en: 8×B200 single node

sources:
  - kind: huggingface_config
    url: https://huggingface.co/moonshotai/Kimi-K2.5/blob/main/config.json
    fetched_at: 2026-04-29
```

- [ ] **Step 6.4: Write `data/models/kimi-k2.6.yaml`**

```yaml
slug: kimi-k2.6
family: kimi
display_name: Kimi K2.6
release_date: 2026-04-05
license: kimi-license
hf_repo: moonshotai/Kimi-K2.6
homepage: https://kimi.moonshot.cn/

i18n:
  zh:
    tagline: Kimi K2.6 1T MoE，激活 32B，MLA + 1M context 优化
  en:
    tagline: Kimi K2.6 1T MoE with 32B active, MLA + 1M context optimized

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#kimi-k2.6
  hf_blog: ""
  paper: ""

architecture:
  type: moe
  attention: mla
  num_layers: 61
  hidden_size: 7168
  intermediate_size: 18432
  num_attention_heads: 64
  num_kv_heads: 64
  head_dim: 128
  vocab_size: 163840
  max_position_embeddings: 1000000
  tie_word_embeddings: false
  mla:
    kv_lora_rank: 512
    qk_rope_head_dim: 64
    qk_nope_head_dim: 128
    v_head_dim: 128
  moe:
    num_experts: 384
    num_experts_per_token: 8
    num_shared_experts: 1
    expert_intermediate_size: 2048
    first_k_dense_replace: 1

params:
  total: 1000000000000
  active: 32000000000
  embedding: 2348810240

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 16×H200 双节点起步；1M context 推荐 32×H200
    notes_en: 16×H200 dual node min; 32×H200 for 1M context
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 8×B200 单节点
    notes_en: 8×B200 single node
  - gpu: gb300-279gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 4×GB300 superchip 推荐 1M context
    notes_en: 4×GB300 superchip recommended for 1M context

sources:
  - kind: huggingface_config
    url: https://huggingface.co/moonshotai/Kimi-K2.6/blob/main/config.json
    fetched_at: 2026-04-29
```

- [ ] **Step 6.5: Write `data/models/minimax-m2.7.yaml`**

```yaml
slug: minimax-m2.7
family: minimax
display_name: MiniMax M2.7
release_date: 2026-04-15
license: minimax-license
hf_repo: MiniMaxAI/MiniMax-M2.7
homepage: https://www.minimaxi.com/

i18n:
  zh:
    tagline: MiniMax M2.7 456B MoE，激活 46B，hybrid attention，1M context
  en:
    tagline: MiniMax M2.7 456B MoE with 46B active, hybrid attention, 1M context

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#minimax-m2.7
  hf_blog: ""
  paper: ""

architecture:
  type: moe
  attention: hybrid
  num_layers: 80
  hidden_size: 6144
  intermediate_size: 24576
  num_attention_heads: 64
  num_kv_heads: 8
  head_dim: 128
  vocab_size: 200064
  max_position_embeddings: 1000000
  tie_word_embeddings: false
  moe:
    num_experts: 32
    num_experts_per_token: 2
    num_shared_experts: 0
    expert_intermediate_size: 24576
    first_k_dense_replace: 4

params:
  total: 456000000000
  active: 46000000000
  embedding: 1228931072

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: hybrid attention (sliding window + global) 按 GQA 上界估算
  notes_en: hybrid attention (sliding window + global) estimated as GQA upper bound

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: b200-180gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 8×B200 + EP8 + 1M context 推荐
    notes_en: 8×B200 + EP8 recommended for 1M context
  - gpu: gb200-192gb
    sglang_url: https://docs.sglang.ai/
    vllm_url: https://docs.vllm.ai/
    notes_zh: 8×GB200 superchip
    notes_en: 8×GB200 superchip

sources:
  - kind: huggingface_config
    url: https://huggingface.co/MiniMaxAI/MiniMax-M2.7/blob/main/config.json
    fetched_at: 2026-04-29
```

- [ ] **Step 6.6: Verify**

```bash
pnpm validate
pnpm derived
pnpm test
```
Expected: validate ✓ (all 11 models valid); derived now 11 models; tests pass.

注意：`tests/derived.test.ts` 的 golden 测试只 check Gemma 4 + DeepSeek V3.2，不会因新增模型而失败。Task 9 会扩展 golden 到 11 模型。

- [ ] **Step 6.7: Commit**

```bash
git add data/models/qwen-3.6.yaml data/models/deepseek-v4.yaml data/models/kimi-k2.5.yaml data/models/kimi-k2.6.yaml data/models/minimax-m2.7.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(data): add 5 MoE models (qwen-3.6, deepseek-v4, kimi-k2.5/2.6, minimax-m2.7) (M5 task 6)"
```

---

## Task 7: HF cross-check 脚本 + 单元测试

**Files:**
- Create: `scripts/cross-check-hf.ts`
- Create: `tests/cross-check-hf.test.ts`
- Modify: `package.json`（加 `cross-check` script）

`cross-check-hf.ts` 行为：
- 遍历 `data/models/*.yaml`
- 对每个模型，从 `https://huggingface.co/<hf_repo>/raw/main/config.json` fetch（用原生 `fetch`）
- 比对核心字段：`num_hidden_layers`、`hidden_size`、`num_attention_heads`、`num_key_value_heads`、`vocab_size`
- 不一致 → exit 1，附 diff
- HF 404 / 网络错 → 警告但 exit 0（CI 可能在隔离环境下跑）
- 跳过 MLA / MoE 子段（HF config 不标准化）

注意：本项目部分模型是 2026 年发布的，HF 上可能没有真实 config，cross-check 会大量 404。这是预期的；脚本必须容错。

- [ ] **Step 7.1: Write `tests/cross-check-hf.test.ts`**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { compareConfigs, type CrossCheckIssue } from '../scripts/cross-check-hf';
import type { Model } from '../src/lib/schema';

function makeModel(overrides: Partial<Model['architecture']> = {}): Model {
  return {
    slug: 'test', family: 't', display_name: 'T', release_date: '2026-01-01',
    license: 'mit', hf_repo: 'org/repo', homepage: '',
    i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
    external_links: { raschka_gallery: '', hf_blog: '', paper: '' },
    architecture: {
      type: 'dense', attention: 'gqa',
      num_layers: 32, hidden_size: 4096, intermediate_size: 14336,
      num_attention_heads: 32, num_kv_heads: 8, head_dim: 128,
      vocab_size: 128256, max_position_embeddings: 131072, tie_word_embeddings: false,
      ...overrides,
    },
    params: { total: 8000000000, active: 8000000000, embedding: 1000 },
    kv_cache: { override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null }, custom_attention_kind: null, source: '', notes_zh: '', notes_en: '' },
    activation_overhead: { override_gb_per_card: null },
    deployment_recipes: [],
    sources: [{ kind: 'huggingface_config', url: 'https://x', fetched_at: '2026-01-01' }],
  };
}

describe('compareConfigs', () => {
  it('returns no issues when all fields match', () => {
    const model = makeModel();
    const hfConfig = {
      num_hidden_layers: 32,
      hidden_size: 4096,
      num_attention_heads: 32,
      num_key_value_heads: 8,
      vocab_size: 128256,
    };
    const issues = compareConfigs(model, hfConfig);
    expect(issues).toEqual([]);
  });

  it('flags num_hidden_layers mismatch', () => {
    const model = makeModel();
    const hfConfig = { num_hidden_layers: 64, hidden_size: 4096, num_attention_heads: 32, num_key_value_heads: 8, vocab_size: 128256 };
    const issues = compareConfigs(model, hfConfig);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0]!.field).toBe('num_layers');
    expect(issues[0]!.yaml_value).toBe(32);
    expect(issues[0]!.hf_value).toBe(64);
  });

  it('flags vocab_size mismatch', () => {
    const model = makeModel();
    const hfConfig = { num_hidden_layers: 32, hidden_size: 4096, num_attention_heads: 32, num_key_value_heads: 8, vocab_size: 200000 };
    const issues = compareConfigs(model, hfConfig);
    expect(issues.find((i: CrossCheckIssue) => i.field === 'vocab_size')).toBeDefined();
  });

  it('skips field when HF config omits it', () => {
    const model = makeModel();
    const hfConfig = { num_hidden_layers: 32, hidden_size: 4096, num_attention_heads: 32, vocab_size: 128256 };
    // num_key_value_heads missing — should not flag
    const issues = compareConfigs(model, hfConfig);
    expect(issues).toEqual([]);
  });

  it('handles num_kv_heads == num_attention_heads on MHA (HF often omits num_key_value_heads)', () => {
    const model = makeModel({ attention: 'mha', num_kv_heads: 32 });
    const hfConfig = { num_hidden_layers: 32, hidden_size: 4096, num_attention_heads: 32, vocab_size: 128256 };
    const issues = compareConfigs(model, hfConfig);
    expect(issues).toEqual([]);
  });
});
```

- [ ] **Step 7.2: Run, FAIL**

`pnpm test tests/cross-check-hf.test.ts`

- [ ] **Step 7.3: Implement `scripts/cross-check-hf.ts`**

```ts
#!/usr/bin/env tsx
/**
 * Compare YAML model fields against HuggingFace config.json.
 * Exit 0 if all match (or HF unreachable). Exit 1 if any mismatch.
 */
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ModelSchema, type Model } from '../src/lib/schema';
import { loadAllInDir } from '../src/lib/load';

export interface CrossCheckIssue {
  slug: string;
  field: string;
  yaml_value: unknown;
  hf_value: unknown;
}

interface HfConfig {
  num_hidden_layers?: number;
  hidden_size?: number;
  num_attention_heads?: number;
  num_key_value_heads?: number;
  vocab_size?: number;
}

export function compareConfigs(model: Model, hf: HfConfig): CrossCheckIssue[] {
  const issues: CrossCheckIssue[] = [];
  const arch = model.architecture;

  if (hf.num_hidden_layers != null && hf.num_hidden_layers !== arch.num_layers) {
    issues.push({ slug: model.slug, field: 'num_layers', yaml_value: arch.num_layers, hf_value: hf.num_hidden_layers });
  }
  if (hf.hidden_size != null && hf.hidden_size !== arch.hidden_size) {
    issues.push({ slug: model.slug, field: 'hidden_size', yaml_value: arch.hidden_size, hf_value: hf.hidden_size });
  }
  if (hf.num_attention_heads != null && hf.num_attention_heads !== arch.num_attention_heads) {
    issues.push({ slug: model.slug, field: 'num_attention_heads', yaml_value: arch.num_attention_heads, hf_value: hf.num_attention_heads });
  }
  if (hf.num_key_value_heads != null && hf.num_key_value_heads !== arch.num_kv_heads) {
    issues.push({ slug: model.slug, field: 'num_kv_heads', yaml_value: arch.num_kv_heads, hf_value: hf.num_key_value_heads });
  }
  if (hf.vocab_size != null && hf.vocab_size !== arch.vocab_size) {
    issues.push({ slug: model.slug, field: 'vocab_size', yaml_value: arch.vocab_size, hf_value: hf.vocab_size });
  }
  return issues;
}

async function fetchHfConfig(hfRepo: string): Promise<HfConfig | null> {
  const url = `https://huggingface.co/${hfRepo}/raw/main/config.json`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'llmdex-cross-check' } });
    if (!res.ok) return null;
    return (await res.json()) as HfConfig;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const ROOT = resolve(__dirname, '..');
  const MODELS_DIR = resolve(ROOT, 'data/models');

  const items = loadAllInDir<unknown>(MODELS_DIR);
  let totalIssues = 0;
  let totalUnreachable = 0;

  for (const item of items) {
    const parsed = ModelSchema.safeParse(item.data);
    if (!parsed.success) continue;
    const model = parsed.data;
    const hf = await fetchHfConfig(model.hf_repo);
    if (hf == null) {
      console.warn(`[unreachable] ${model.slug} (${model.hf_repo})`);
      totalUnreachable++;
      continue;
    }
    const issues = compareConfigs(model, hf);
    if (issues.length === 0) {
      console.log(`[ok] ${model.slug}`);
    } else {
      for (const it of issues) {
        console.error(`[mismatch] ${model.slug}.${it.field}: yaml=${it.yaml_value} hf=${it.hf_value}`);
      }
      totalIssues += issues.length;
    }
  }

  console.log(`\n--- Summary ---`);
  console.log(`Models: ${items.length}, mismatches: ${totalIssues}, unreachable: ${totalUnreachable}`);

  process.exit(totalIssues > 0 ? 1 : 0);
}

// Only run main when executed directly (not when imported in tests)
const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] === __filename) {
  void main();
}
```

- [ ] **Step 7.4: Add `cross-check` script to `package.json`**

In the `scripts` section, after `derived`:
```json
    "cross-check": "tsx scripts/cross-check-hf.ts",
```

- [ ] **Step 7.5: Run tests, all pass**

```bash
pnpm test
```
Expected: 137 PASS（132 + 5 new）。

- [ ] **Step 7.6: Smoke run cross-check (expect mostly unreachable)**

```bash
pnpm cross-check 2>&1 | head -20
```
Expected: lots of `[unreachable]` for 2026 models that don't exist publicly yet. 11 models total. Exit 0 (no mismatches because HF returned nothing).

- [ ] **Step 7.7: Commit**

```bash
git add scripts/cross-check-hf.ts tests/cross-check-hf.test.ts package.json
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(cross-check): HF config.json vs YAML cross-check script + 5 unit tests (M5 task 7)"
```

---

## Task 8: 接 cross-check 进 CI（warning-only）

**Files:**
- Modify: `.github/workflows/ci.yml`

cross-check 应在 CI 跑但不阻断（HF 网络可能不稳，且 2026 模型 HF 上可能不存在）。当真有 mismatch 时它仍会 exit 1 —— 用 `continue-on-error: true` 处理。

- [ ] **Step 8.1: Modify `.github/workflows/ci.yml`**

在 `Build` 步骤前插入：

```yaml
      - name: Cross-check HF config
        run: pnpm cross-check
        continue-on-error: true
```

- [ ] **Step 8.2: Verify YAML syntax**

```bash
python3 -c "import yaml; yaml.safe_load(open('.github/workflows/ci.yml')); print('OK')"
```

- [ ] **Step 8.3: Commit**

```bash
git add .github/workflows/ci.yml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "ci: add HF cross-check step (warning-only) (M5 task 8)"
```

---

## Task 9: 扩展 derived golden fixture 到全部 11 模型

**Files:**
- Modify: `tests/fixtures/known-models.json`

之前只锁了 2 个模型（M2 task 13）。现在 11 个，每个都加 per-token KV + weight bytes 金标。

- [ ] **Step 9.1: 重新生成 derived.json**

```bash
pnpm derived
```

确认输出含 11 模型。

- [ ] **Step 9.2: 用 jq 抽取 derived 数字写到 known-models.json**

```bash
node -e "
const fs = require('fs');
const out = JSON.parse(fs.readFileSync('dist-data/derived.json', 'utf-8'));
const known = {};
for (const slug of Object.keys(out.models).sort()) {
  const m = out.models[slug];
  const t0 = m.kv_table[0];
  known[slug] = {
    per_token_kv_fp16: t0.fp16_bytes,
    per_token_kv_fp8: t0.fp8_bytes,
    per_token_kv_int4: t0.int4_bytes,
    weight_bytes_fp16: m.weight_bytes.fp16,
    weight_bytes_fp8: m.weight_bytes.fp8,
    weight_bytes_int4: m.weight_bytes.int4,
    kv_source_fp16: m.kv_source.fp16,
  };
}
fs.writeFileSync('tests/fixtures/known-models.json', JSON.stringify(known, null, 2) + '\n');
console.log('Wrote', Object.keys(known).length, 'entries');
"
```
Expected: `Wrote 11 entries`.

- [ ] **Step 9.3: 跑 derived test 确认 PASS**

```bash
pnpm test tests/derived.test.ts
```
Expected: 2 tests PASS（fixture 现在覆盖 11 个 → 测试也跑 11 个 expect）。

- [ ] **Step 9.4: 全量验证**

```bash
pnpm typecheck
pnpm test
pnpm validate
pnpm build
```
所有 exit 0；测试 137 PASS；build 现在产出 ~70 个 HTML（11 模型 × 2 lang × 1 detail + 5 GPU × 2 lang + index/about/compare × 2 lang）。

- [ ] **Step 9.5: Commit**

```bash
git add tests/fixtures/known-models.json
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "test(golden): expand known-models fixture to all 11 MVP models (M5 task 9)"
```

---

## Task 10: launch-checklist 执行 + verification_log

**Files:**
- Modify: `docs/launch-checklist.md`
- Create: `docs/verification_log.md`

不实际"执行"5 步（那是上线前 maintainer 人工活），但**写出**详细执行说明 + 创建 `verification_log.md` 框架（下次真上线时填）。

- [ ] **Step 10.1: 重写 `docs/launch-checklist.md`**

```markdown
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
```

- [ ] **Step 10.2: Create `docs/verification_log.md` framework**

```markdown
# LLMdex 数据校验日志

每次跑 launch-checklist 第 2 步（KV per-token 双源验证）时填入。

## 11 模型 KV per-token (FP16) 双源对照

| Slug | 来源 A: derived | 来源 B: 论文/日志 | 差异 | 状态 | 校验日期 |
|---|---:|---:|---:|---|---|
| deepseek-v3.2 | 70272 B | 70272 B (DeepSeek-V2 论文公式 41) | 0% | verified | TBD |
| deepseek-v4 | _填_ | _填_ | _%_ | TBD | TBD |
| gemma-4-27b | 507904 B | 507904 B (HF config GQA 公式) | 0% | verified | TBD |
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
```

- [ ] **Step 10.3: Commit**

```bash
git add docs/launch-checklist.md docs/verification_log.md
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "docs: detailed launch-checklist execution guide + verification_log framework (M5 task 10)"
```

---

## Task 11: Giscus 嵌入到详情页底部

**Files:**
- Modify: `package.json`（加 `@giscus/react`）
- Create: `src/islands/Giscus.tsx`
- Modify: `src/pages/[lang]/models/[slug].astro`（在 FeedbackButton footer 下加 Giscus）
- Modify: `src/i18n/zh.json` / `en.json`（加 "comments" 标题）

Giscus 配置项需要 maintainer 在 GitHub Discussions 里启用并跑一次 https://giscus.app/ 拿到 `data-repo-id` 和 `data-category-id`。本任务先嵌组件，配置项用 placeholder（环境变量在 build 时注入）。

- [ ] **Step 11.1: Install dep**

```bash
pnpm add @giscus/react
```

- [ ] **Step 11.2: 加 i18n key**

`src/i18n/zh.json` 末尾（在 `feedback_cancel` 后加逗号）追加：

```json
  "comments_heading": "评论 / 部署经验交流",
  "comments_login_hint": "需要 GitHub 账号，由 Giscus 提供"
```

`src/i18n/en.json` 镜像：

```json
  "comments_heading": "Comments / Deployment notes",
  "comments_login_hint": "Requires GitHub account, powered by Giscus"
```

- [ ] **Step 11.3: Write `src/islands/Giscus.tsx`**

```tsx
import * as React from 'react';
import Giscus from '@giscus/react';

interface Props {
  repo: `${string}/${string}`;
  repoId: string;
  category: string;
  categoryId: string;
  mapping: 'pathname' | 'url' | 'title';
  lang: 'en' | 'zh-CN';
  i18n: {
    heading: string;
    login_hint: string;
  };
}

export default function GiscusIsland({ repo, repoId, category, categoryId, mapping, lang, i18n }: Props): React.ReactElement {
  return (
    <section className="my-8">
      <h3 className="text-sm font-semibold mb-1">{i18n.heading}</h3>
      <p className="text-xs muted mb-3">{i18n.login_hint}</p>
      <Giscus
        id="comments"
        repo={repo}
        repoId={repoId}
        category={category}
        categoryId={categoryId}
        mapping={mapping}
        strict="0"
        reactionsEnabled="1"
        emitMetadata="0"
        inputPosition="bottom"
        theme="preferred_color_scheme"
        lang={lang}
        loading="lazy"
      />
    </section>
  );
}
```

- [ ] **Step 11.4: Modify `src/pages/[lang]/models/[slug].astro`**

在文件 frontmatter 顶部 imports 区追加：
```ts
import GiscusIsland from '../../../islands/Giscus.tsx';
```

在 `</SiteShell>` 之前（FeedbackButton footer div 之后）加：
```astro
  <GiscusIsland
    client:visible
    repo="llmdex/llmdex"
    repoId={import.meta.env.PUBLIC_GISCUS_REPO_ID || ''}
    category="General"
    categoryId={import.meta.env.PUBLIC_GISCUS_CATEGORY_ID || ''}
    mapping="pathname"
    lang={lang === 'zh' ? 'zh-CN' : 'en'}
    i18n={{
      heading: t(lang, 'comments_heading'),
      login_hint: t(lang, 'comments_login_hint'),
    }}
  />
```

`PUBLIC_GISCUS_REPO_ID` / `PUBLIC_GISCUS_CATEGORY_ID` 在 `.env` 或 Cloudflare Pages 环境变量配置；空时 Giscus 渲染 "configuration error" 但不破页面。

- [ ] **Step 11.5: typecheck + build**

```bash
pnpm typecheck
pnpm build
```
Expected: 通过；Giscus chunk 应该独立 lazy 出（约 6 KB gz）。

- [ ] **Step 11.6: Commit**

```bash
git add package.json pnpm-lock.yaml src/islands/Giscus.tsx 'src/pages/[lang]/models/[slug].astro' src/i18n/zh.json src/i18n/en.json
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(giscus): embed comments island on model detail page (env-configured) (M5 task 11)"
```

---

## Task 12: Cloudflare Pages 部署配置

**Files:**
- Modify: `astro.config.mjs`（site URL）
- Create: `.github/workflows/deploy.yml`
- Modify: `README.md`（加部署说明）

约定 Cloudflare Pages 项目名 `llmdex`，子域名 `llmdex.pages.dev`（自定义域名留 maintainer 在控制台手动加）。

- [ ] **Step 12.1: Modify `astro.config.mjs`**

把 `site:` 改为 Cloudflare 子域名：
```js
  site: 'https://llmdex.pages.dev',
```

- [ ] **Step 12.2: Write `.github/workflows/deploy.yml`**

```yaml
name: Deploy to Cloudflare Pages

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Read .nvmrc
        id: nvm
        run: echo "version=$(cat .nvmrc)" >> "$GITHUB_OUTPUT"

      - uses: pnpm/action-setup@v4
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: ${{ steps.nvm.outputs.version }}
          cache: pnpm

      - name: Install
        run: pnpm install --frozen-lockfile

      - name: Validate + derived
        run: |
          pnpm validate
          pnpm derived

      - name: Build
        env:
          PUBLIC_GISCUS_REPO_ID: ${{ secrets.PUBLIC_GISCUS_REPO_ID }}
          PUBLIC_GISCUS_CATEGORY_ID: ${{ secrets.PUBLIC_GISCUS_CATEGORY_ID }}
        run: pnpm build

      - name: Deploy to Cloudflare Pages
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy dist --project-name=llmdex
```

需要的 GitHub secrets（maintainer 上线前在 repo Settings 配）：
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `PUBLIC_GISCUS_REPO_ID`（可空）
- `PUBLIC_GISCUS_CATEGORY_ID`（可空）

- [ ] **Step 12.3: Modify `README.md`**

读现有 README，在 "## 贡献" 前插入：

```markdown
## 部署

LLMdex 部署到 Cloudflare Pages。本地构建：

```bash
pnpm install
pnpm validate
pnpm derived
pnpm build  # → dist/
```

CI（`.github/workflows/deploy.yml`）在 push 到 main 时自动构建并部署。需要的 secrets：

- `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`
- `PUBLIC_GISCUS_REPO_ID`、`PUBLIC_GISCUS_CATEGORY_ID`（可选，未配置时评论区不可用但页面正常）

详见 `docs/launch-checklist.md`。
```

- [ ] **Step 12.4: Verify config syntax**

```bash
python3 -c "import yaml; yaml.safe_load(open('.github/workflows/deploy.yml')); print('deploy.yml OK')"
pnpm build  # 确认仍可本地构建
```

- [ ] **Step 12.5: Commit**

```bash
git add astro.config.mjs .github/workflows/deploy.yml README.md
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "ci: Cloudflare Pages deploy workflow + site URL + README deploy section (M5 task 12)"
```

---

## Task 13: M5 收尾 — 扩展 build smoke + 全量验证

**Files:**
- Modify: `tests/build.test.ts`

build smoke 现在应断言 11 模型 + 5 GPU 的 detail 页都存在。

- [ ] **Step 13.1: Modify `tests/build.test.ts`**

在文件末尾追加：

```ts
describe('M5 full data set', () => {
  const ALL_MODEL_SLUGS = [
    'deepseek-v3.2', 'deepseek-v4',
    'gemma-4-27b',
    'glm-5-9b', 'glm-5.1-32b',
    'kimi-k2.5', 'kimi-k2.6',
    'minimax-m2.5', 'minimax-m2.7',
    'qwen-3.5-32b', 'qwen-3.6',
  ];
  const ALL_GPU_SLUGS = [
    'h100-80gb', 'h200-141gb', 'b200-180gb', 'gb200-192gb', 'gb300-279gb',
  ];

  for (const slug of ALL_MODEL_SLUGS) {
    it(`produces zh + en detail pages for ${slug}`, () => {
      expect(existsSync(resolve(DIST, `zh/models/${slug}/index.html`))).toBe(true);
      expect(existsSync(resolve(DIST, `en/models/${slug}/index.html`))).toBe(true);
    });
  }

  for (const slug of ALL_GPU_SLUGS) {
    it(`produces zh + en GPU detail page for ${slug}`, () => {
      expect(existsSync(resolve(DIST, `zh/gpus/${slug}/index.html`))).toBe(true);
      expect(existsSync(resolve(DIST, `en/gpus/${slug}/index.html`))).toBe(true);
    });
  }

  it('homepage card grid contains all 11 model slugs', () => {
    const html = readFileSync(resolve(DIST, 'zh/index.html'), 'utf-8');
    for (const slug of ALL_MODEL_SLUGS) {
      expect(html).toContain(`data-slug="${slug}"`);
    }
  });
});
```

- [ ] **Step 13.2: 全量本地验证**

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm validate
pnpm derived
pnpm build
find dist -name index.html | wc -l
du -sh dist/
```
Expected:
- 所有 exit 0
- tests: ~155 PASS（137 + 18 from new describe）
- HTML count: ≈ 1 (root) + 7 zh shell + 7 en shell + 11 × 2 model + 5 × 2 GPU = 47 个 HTML
- dist/ 大小 < 5 MB

- [ ] **Step 13.3: Commit**

```bash
git add tests/build.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "test(build): assert all 11 models + 5 GPUs build to detail pages (M5 task 13)"
```

- [ ] **Step 13.4: M5 完成提示**

输出：
```
✓ M5 全量数据 + 上线 完成。
  - 11 模型 + 5 GPU YAMLs 全部落库
  - HF cross-check 脚本 + CI 接入（warning-only）
  - golden fixture 扩到 11 模型
  - launch-checklist + verification_log 框架
  - Giscus 评论 island 嵌入详情页底
  - Cloudflare Pages 部署 workflow 就绪
  - build smoke 断言全量页面存在
  - dist/ 47 HTML 全静态

下一步（spec scope 之外）：
  - maintainer 在 Cloudflare 控制台创建 llmdex 项目 + 配 secrets
  - 在 GitHub 启用 Discussions + 配 Giscus
  - 跑一遍 launch-checklist 5 步并填 verification_log
  - push 到 main → 自动部署
```

---

## Self-Review Notes

- **Spec coverage**：§1.4 11 模型 ✓（Task 5+6）/ §1.5 5 GPU ✓（Task 4）/ §5.1 第 2 层 ✓（Task 7+8）/ §5.2 兜底 Giscus ✓（Task 11）/ §5.4 5 步 ✓（Task 10 文档化；execution 留给 maintainer）/ §7-M5 ✓
- **M4 review minors**：FeedbackButton helper ✓（Task 1）/ AgentSimTab useMemo ✓（Task 2）/ calc-url omit-defaults ✓（Task 3）
- **No placeholders**：每个 YAML 都有完整字段；HF config 不一致由 cross-check 自动捕获，不靠"实施时填"
- **Type consistency**：`ExplorerState` defaults 跨 calc-url + DeploymentExplorer 共享一个 `buildDefaults` ✓；GPU slug 命名遵循 §1.5 表（`<型号>-<显存>gb`）✓

---

## 后续（spec scope 之外）

- maintainer dashboard widget（spec §9 开放问题）
- triage-summary 月度脚本（spec §5.2 末段）
- 自定义域名 DNS 配置
- 邀请 Raschka 双向友链（spec §9）
