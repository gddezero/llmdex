# LLMdex M2 · 核心计算库实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 LLMdex 所有计算的纯函数库（KV 公式、权重拆分、并行约束、GPU 预算、Agent 多轮模拟），并产出 `derived.ts` 把模型数据转成 build artifact。M3 静态页与 M4 交互 island 都直接消费这一层。

**Architecture:** 8 个职责单一、纯函数的 TS 模块，全部 TDD。每个函数只读 schema 类型，输出可序列化值，不做 I/O 也不依赖框架。`derived.ts` 编排者：扫描 `data/models/*.yaml` + `data/gpus/*.yaml`，喂给纯函数算出每模型的指纹数字（per-token KV、权重 GB、典型档位），写到 `dist-data/derived.json`。建立 `tests/fixtures/known-models.json` 金标做回归。

**Tech Stack:** TypeScript (strict)、zod (复用 M1 ModelSchema/GPUSchema)、Vitest，无新增依赖。

**Spec reference:** §3.3 KV 公式 / §3.4 per-token 表 / §3.5 权重 / §3.6 并行约束 / §3.7 KV 预算 / §4.1 KV 计算器（提供给 M3-M4 的接口）/ §4.2 Agent 模拟（公式在此实现，UI 在 M4）/ §7-M2

**Out of scope (deferred to later milestones):**
- UI / 组件 / 路由 / i18n 渲染 → M3+M4
- URL ↔ state 同步、islands、控件 → M4
- HF cross-check 脚本、Cloudflare 部署 → M5
- 启发式默认值 / preset 自动产生 → M4 接 `data/presets/recipes-templates.yaml`

---

## File Structure

| 路径 | 责任 | 操作 |
|---|---|---|
| `src/lib/quant.ts` | `bytes_per_elem(QuantLevel)` 单一函数 | Create |
| `src/lib/format.ts` | bytes → human-readable（KB/MB/GB/TB） | Create |
| `src/lib/kv-formulas.ts` | 按 attention 分派的 KV bytes/token/layer + override 路径 | Create |
| `src/lib/context-tiers.ts` | 标准 context 档位 + per-token KV 表生成 | Create |
| `src/lib/weights.ts` | 模型总权重 bytes + per-card 切分（dense/MoE） | Create |
| `src/lib/parallelism.ts` | TP/EP/DP 约束校验、world_size 一致性 | Create |
| `src/lib/gpu-budget.ts` | per-card KV 预算 + 集群总 KV + 容量翻译 | Create |
| `src/lib/agent-sim.ts` | 多轮 KV 增长 + 适配判断 | Create |
| `scripts/derived.ts` | CLI：扫 data/，产出 `dist-data/derived.json` build artifact | Create |
| `tests/fixtures/known-models.json` | 金标数字（回归基线） | Create |
| `tests/quant.test.ts` | quant 单测 | Create |
| `tests/format.test.ts` | format 单测 | Create |
| `tests/kv-formulas.test.ts` | 每种 attention × 每种 quant + override + custom | Create |
| `tests/context-tiers.test.ts` | 档位生成 | Create |
| `tests/weights.test.ts` | dense + MoE 权重 + per-card 切分 | Create |
| `tests/parallelism.test.ts` | 约束验证 + 失败分支 | Create |
| `tests/gpu-budget.test.ts` | 预算公式 + 容量翻译 + 边界 | Create |
| `tests/agent-sim.test.ts` | 多轮 + prefix cache + 并发 | Create |
| `tests/derived.test.ts` | derived.ts 输出与金标对照 | Create |
| `package.json` | 加 `derived` script、`build:data` 钩子 | Modify |
| `.gitignore` | 忽略 `dist-data/` | Modify |

**模块依赖图**：

```
quant ─────┐
           ├─→ kv-formulas ──→ context-tiers ──┐
format ────┘                                    │
                                                ├─→ derived.ts
quant ─→ weights ─┬─→ gpu-budget ──→ agent-sim ─┤
parallelism ──────┘                              │
                                                 ↓
                                       dist-data/derived.json
```

---

## Task 1: quant.ts — bytes_per_elem

**Files:**
- Create: `src/lib/quant.ts`
- Create: `tests/quant.test.ts`

- [ ] **Step 1.1: 写失败测试**

```ts
// tests/quant.test.ts
import { describe, it, expect } from 'vitest';
import { bytesPerElem } from '../src/lib/quant';

describe('bytesPerElem', () => {
  it('returns 2 for fp16', () => {
    expect(bytesPerElem('fp16')).toBe(2);
  });
  it('returns 1 for fp8', () => {
    expect(bytesPerElem('fp8')).toBe(1);
  });
  it('returns 0.5 for int4', () => {
    expect(bytesPerElem('int4')).toBe(0.5);
  });
});
```

- [ ] **Step 1.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/quant.test.ts`
Expected: `Failed to load url ../src/lib/quant`.

- [ ] **Step 1.3: 实现 `src/lib/quant.ts`**

```ts
import type { QuantLevel } from './schema';

const TABLE: Record<QuantLevel, number> = {
  fp16: 2,
  fp8: 1,
  int4: 0.5,
};

export function bytesPerElem(q: QuantLevel): number {
  return TABLE[q];
}
```

- [ ] **Step 1.4: 跑测试，确认 PASS**

Run: `pnpm test`
Expected: 13 PASS（M1 的 10 + 新 3）。

- [ ] **Step 1.5: Commit**

```bash
git add src/lib/quant.ts tests/quant.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(quant): bytes_per_elem dispatch table (M2 task 1)"
```

---

## Task 2: format.ts — 人类可读字节

**Files:**
- Create: `src/lib/format.ts`
- Create: `tests/format.test.ts`

格式化规则：自动选 B/KB/MB/GB/TB（1024 进制），保留 2 位有效数字（≥10 时 1 位小数，<10 时 2 位小数），单位空格分隔。

| 输入 bytes | 期望输出 |
|---:|:---|
| 0 | `0 B` |
| 512 | `512 B` |
| 1024 | `1.00 KB` |
| 1536 | `1.50 KB` |
| 1048576 | `1.00 MB` |
| 1073741824 | `1.00 GB` |
| 1099511627776 | `1.00 TB` |
| 71_000_000_000 (`= 71 GB`) | `66.1 GB` |
| 142_000_000_000 (`= 142 GB`) | `132 GB` |

- [ ] **Step 2.1: 写失败测试**

```ts
// tests/format.test.ts
import { describe, it, expect } from 'vitest';
import { formatBytes } from '../src/lib/format';

describe('formatBytes', () => {
  const cases: Array<[number, string]> = [
    [0, '0 B'],
    [512, '512 B'],
    [1024, '1.00 KB'],
    [1536, '1.50 KB'],
    [1024 * 1024, '1.00 MB'],
    [1024 * 1024 * 1024, '1.00 GB'],
    [1024 * 1024 * 1024 * 1024, '1.00 TB'],
  ];
  for (const [input, expected] of cases) {
    it(`formats ${input} → ${expected}`, () => {
      expect(formatBytes(input)).toBe(expected);
    });
  }

  it('uses 1 decimal when value >= 10', () => {
    expect(formatBytes(15.5 * 1024 * 1024 * 1024)).toBe('15.5 GB');
  });

  it('uses 0 decimals when value >= 100', () => {
    expect(formatBytes(132 * 1024 * 1024 * 1024)).toBe('132 GB');
  });

  it('throws on negative', () => {
    expect(() => formatBytes(-1)).toThrow(/non-negative/);
  });
});
```

- [ ] **Step 2.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/format.test.ts`
Expected: 模块找不到。

- [ ] **Step 2.3: 实现 `src/lib/format.ts`**

```ts
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

export function formatBytes(bytes: number): string {
  if (bytes < 0) {
    throw new Error('formatBytes: input must be non-negative');
  }
  if (bytes === 0) return '0 B';
  let unitIndex = 0;
  let value = bytes;
  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) {
    return `${Math.round(value)} ${UNITS[unitIndex]}`;
  }
  let decimals: number;
  if (value >= 100) decimals = 0;
  else if (value >= 10) decimals = 1;
  else decimals = 2;
  return `${value.toFixed(decimals)} ${UNITS[unitIndex]}`;
}
```

- [ ] **Step 2.4: 跑测试，确认 PASS**

Run: `pnpm test`
Expected: 全部 PASS（含新加约 10 个）。

- [ ] **Step 2.5: Commit**

```bash
git add src/lib/format.ts tests/format.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(format): bytes-to-human formatter with auto unit selection (M2 task 2)"
```

---

## Task 3: kv-formulas.ts — MHA/GQA/MQA per-token

**Files:**
- Create: `src/lib/kv-formulas.ts`
- Create: `tests/kv-formulas.test.ts`

接口设计（本任务只暴露内部 helper；公共 API 在 Task 5 整合）：

```ts
// 给定 architecture 段 + quant，返回 KV bytes per token per layer
function kvBytesPerTokenPerLayer(
  arch: Model['architecture'],
  quant: QuantLevel,
): number;
```

公式：
- MHA: `2 × num_attention_heads × head_dim × bpe`
- GQA: `2 × num_kv_heads × head_dim × bpe`
- MQA: `2 × 1 × head_dim × bpe`

（其中 `2` = K + V 各一份；`bpe = bytesPerElem(quant)`。）

- [ ] **Step 3.1: 写失败测试**

```ts
// tests/kv-formulas.test.ts
import { describe, it, expect } from 'vitest';
import { kvBytesPerTokenPerLayer } from '../src/lib/kv-formulas';
import type { Model } from '../src/lib/schema';

const baseArch = {
  type: 'dense' as const,
  attention: 'mha' as const,
  num_layers: 32,
  hidden_size: 4096,
  intermediate_size: 14336,
  num_attention_heads: 32,
  num_kv_heads: 32,
  head_dim: 128,
  vocab_size: 128256,
  max_position_embeddings: 131072,
  tie_word_embeddings: false,
} satisfies Model['architecture'];

describe('kvBytesPerTokenPerLayer · simple attention', () => {
  it('MHA: 2 × heads × head_dim × bpe(fp16)', () => {
    const arch = { ...baseArch, attention: 'mha' as const };
    // 2 × 32 × 128 × 2 = 16384
    expect(kvBytesPerTokenPerLayer(arch, 'fp16')).toBe(16384);
  });

  it('MHA fp8 = half of fp16', () => {
    const arch = { ...baseArch, attention: 'mha' as const };
    expect(kvBytesPerTokenPerLayer(arch, 'fp8')).toBe(8192);
  });

  it('MHA int4 = quarter of fp16', () => {
    const arch = { ...baseArch, attention: 'mha' as const };
    expect(kvBytesPerTokenPerLayer(arch, 'int4')).toBe(4096);
  });

  it('GQA uses num_kv_heads, not num_attention_heads', () => {
    const arch = { ...baseArch, attention: 'gqa' as const, num_kv_heads: 8 };
    // 2 × 8 × 128 × 2 = 4096
    expect(kvBytesPerTokenPerLayer(arch, 'fp16')).toBe(4096);
  });

  it('MQA always uses 1 head', () => {
    const arch = { ...baseArch, attention: 'mqa' as const, num_kv_heads: 4 };
    // 2 × 1 × 128 × 2 = 512
    expect(kvBytesPerTokenPerLayer(arch, 'fp16')).toBe(512);
  });
});
```

- [ ] **Step 3.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/kv-formulas.test.ts`
Expected: 模块找不到。

- [ ] **Step 3.3: 实现 `src/lib/kv-formulas.ts`（先支持 MHA/GQA/MQA）**

```ts
import type { Model, QuantLevel } from './schema';
import { bytesPerElem } from './quant';

type Architecture = Model['architecture'];

export function kvBytesPerTokenPerLayer(arch: Architecture, quant: QuantLevel): number {
  const bpe = bytesPerElem(quant);
  switch (arch.attention) {
    case 'mha':
      return 2 * arch.num_attention_heads * arch.head_dim * bpe;
    case 'gqa':
      return 2 * arch.num_kv_heads * arch.head_dim * bpe;
    case 'mqa':
      return 2 * 1 * arch.head_dim * bpe;
    case 'mla':
    case 'hybrid':
      throw new Error(`kvBytesPerTokenPerLayer: ${arch.attention} not yet implemented`);
    default: {
      const _exhaustive: never = arch.attention;
      throw new Error(`unknown attention: ${_exhaustive as string}`);
    }
  }
}
```

- [ ] **Step 3.4: 跑测试，确认 5 PASS**

Run: `pnpm test`
Expected: 全部 PASS。

- [ ] **Step 3.5: Commit**

```bash
git add src/lib/kv-formulas.ts tests/kv-formulas.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(kv): per-token-per-layer KV formula for MHA/GQA/MQA (M2 task 3)"
```

---

## Task 4: kv-formulas.ts — MLA + Hybrid

**Files:**
- Modify: `src/lib/kv-formulas.ts`
- Modify: `tests/kv-formulas.test.ts`

公式：
- MLA：`(kv_lora_rank + qk_rope_head_dim) × bpe` —— 注意没有 `× 2`，因为 MLA 把 K/V 压成单一 latent，论文公式 41。
- Hybrid：MVP 不实现完整逐层模型，仅提供清晰的"未实现"错误。Gemma 4 的 hybrid（sliding window + global）暂用 GQA 公式作为近似（在 §3.3 表里把 hybrid 视为 GQA 的"按层计数"延伸）—— 我们按 GQA 公式算 per-token-per-layer，由调用方乘 num_layers 得到的总 KV 已是 sliding window 不感知的上界估计。Hybrid 路径标 `notes_zh: "近似按 GQA 估算"`（在 derived.ts 中产出）。

判定优先级（公共 API 在 Task 5 引入）：本任务只是把 MLA 和 Hybrid 写进 `kvBytesPerTokenPerLayer` 内部分派。

- [ ] **Step 4.1: 写失败测试**

追加到 `tests/kv-formulas.test.ts`：

```ts
const mlaArch = {
  ...baseArch,
  attention: 'mla' as const,
  num_attention_heads: 128,
  num_kv_heads: 128,
  head_dim: 128,
  mla: {
    kv_lora_rank: 512,
    qk_rope_head_dim: 64,
    qk_nope_head_dim: 128,
    v_head_dim: 128,
  },
} satisfies Model['architecture'];

describe('kvBytesPerTokenPerLayer · MLA', () => {
  it('MLA fp16: (kv_lora_rank + qk_rope_head_dim) × bpe', () => {
    // (512 + 64) × 2 = 1152
    expect(kvBytesPerTokenPerLayer(mlaArch, 'fp16')).toBe(1152);
  });

  it('MLA fp8: half of fp16', () => {
    expect(kvBytesPerTokenPerLayer(mlaArch, 'fp8')).toBe(576);
  });

  it('MLA missing mla subsection throws', () => {
    const broken = { ...mlaArch, mla: undefined };
    expect(() => kvBytesPerTokenPerLayer(broken, 'fp16')).toThrow(/mla.*missing/i);
  });
});

describe('kvBytesPerTokenPerLayer · Hybrid', () => {
  it('hybrid uses GQA approximation (num_kv_heads × head_dim × 2 × bpe)', () => {
    const arch = { ...baseArch, attention: 'hybrid' as const, num_kv_heads: 16, head_dim: 256 };
    // 2 × 16 × 256 × 2 = 16384
    expect(kvBytesPerTokenPerLayer(arch, 'fp16')).toBe(16384);
  });
});
```

- [ ] **Step 4.2: 跑测试，确认 FAIL（MLA throws not-implemented；Hybrid throws not-implemented）**

Run: `pnpm test tests/kv-formulas.test.ts`
Expected: 4 new fail.

- [ ] **Step 4.3: 修改 `src/lib/kv-formulas.ts` 实现 MLA + Hybrid**

把现有的 mla / hybrid 分支替换为：

```ts
    case 'mla': {
      if (!arch.mla) {
        throw new Error('kvBytesPerTokenPerLayer: mla subsection missing for attention=mla');
      }
      return (arch.mla.kv_lora_rank + arch.mla.qk_rope_head_dim) * bpe;
    }
    case 'hybrid':
      // MVP approximation: treat hybrid as GQA-equivalent (upper bound, ignores sliding-window discount)
      return 2 * arch.num_kv_heads * arch.head_dim * bpe;
```

- [ ] **Step 4.4: 跑测试，确认全 PASS**

Run: `pnpm test`
Expected: 9 PASS in kv-formulas + others.

- [ ] **Step 4.5: Commit**

```bash
git add src/lib/kv-formulas.ts tests/kv-formulas.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(kv): add MLA (DeepSeek paper formula 41) + hybrid GQA-approx (M2 task 4)"
```

---

## Task 5: kv-formulas.ts — Override 路径 + 公共 API

**Files:**
- Modify: `src/lib/kv-formulas.ts`
- Modify: `tests/kv-formulas.test.ts`

公共 API：

```ts
export interface KvFormulaResult {
  bytes_per_token_per_layer: number;
  source: 'formula' | 'override' | 'custom';
  attention: AttentionKind | 'custom';
  notes?: string;
}

export function kvPerTokenPerLayer(model: Model, quant: QuantLevel): KvFormulaResult;
```

判定优先级（spec §3.3）：
1. `model.kv_cache.override_bytes_per_token_per_layer[quant]` 非 null → 使用覆盖值，source = `'override'`
2. `model.kv_cache.custom_attention_kind` 非 null → 必须配合 override 使用（schema 已校验过），但若程序到这里仍 null → throw
3. 否则按公式分派（Task 3-4），source = `'formula'`

- [ ] **Step 5.1: 写失败测试**

追加：

```ts
import { kvPerTokenPerLayer, type KvFormulaResult } from '../src/lib/kv-formulas';

function makeModel(overrides: Partial<Model>): Model {
  // minimal valid model around baseArch dense GQA
  const base: Model = {
    slug: 'test-model',
    family: 'test',
    display_name: 'Test',
    release_date: '2026-01-01',
    license: 'mit',
    hf_repo: 'test/test',
    homepage: '',
    i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
    external_links: { raschka_gallery: '', hf_blog: '', paper: '' },
    architecture: { ...baseArch, attention: 'gqa', num_kv_heads: 8 },
    params: { total: 1000000, active: 1000000, embedding: 1000 },
    kv_cache: {
      override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null },
      custom_attention_kind: null,
      source: '',
      notes_zh: '',
      notes_en: '',
    },
    activation_overhead: { override_gb_per_card: null },
    deployment_recipes: [],
    sources: [
      { kind: 'huggingface_config', url: 'https://x/config.json', fetched_at: '2026-04-28' },
    ],
  };
  return { ...base, ...overrides };
}

describe('kvPerTokenPerLayer · public API', () => {
  it('uses formula when no override and no custom_attention_kind', () => {
    const m = makeModel({});
    const r = kvPerTokenPerLayer(m, 'fp16');
    expect(r.source).toBe('formula');
    expect(r.attention).toBe('gqa');
    // 2 × 8 × 128 × 2 = 4096
    expect(r.bytes_per_token_per_layer).toBe(4096);
  });

  it('uses override when override_bytes[quant] is non-null', () => {
    const m = makeModel({
      kv_cache: {
        override_bytes_per_token_per_layer: { fp16: 999, fp8: null, int4: null },
        custom_attention_kind: null,
        source: 'paper',
        notes_zh: '',
        notes_en: '',
      },
    });
    const r = kvPerTokenPerLayer(m, 'fp16');
    expect(r.source).toBe('override');
    expect(r.bytes_per_token_per_layer).toBe(999);
  });

  it('uses formula for fp8 even when fp16 has override (per-quant)', () => {
    const m = makeModel({
      kv_cache: {
        override_bytes_per_token_per_layer: { fp16: 999, fp8: null, int4: null },
        custom_attention_kind: null,
        source: '',
        notes_zh: '',
        notes_en: '',
      },
    });
    const r = kvPerTokenPerLayer(m, 'fp8');
    expect(r.source).toBe('formula');
    // 2 × 8 × 128 × 1 = 2048
    expect(r.bytes_per_token_per_layer).toBe(2048);
  });

  it('custom_attention_kind requires override (schema-enforced; library throws if reached without)', () => {
    const m = makeModel({
      kv_cache: {
        override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null },
        custom_attention_kind: 'differential-attention',
        source: '',
        notes_zh: '',
        notes_en: '',
      },
    });
    expect(() => kvPerTokenPerLayer(m, 'fp16')).toThrow(/custom_attention_kind.*requires.*override/i);
  });

  it('custom_attention_kind with matching override returns custom source', () => {
    const m = makeModel({
      kv_cache: {
        override_bytes_per_token_per_layer: { fp16: 777, fp8: 388, int4: null },
        custom_attention_kind: 'differential-attention',
        source: 'measurement',
        notes_zh: '',
        notes_en: '',
      },
    });
    const r = kvPerTokenPerLayer(m, 'fp16');
    expect(r.source).toBe('custom');
    expect(r.attention).toBe('custom');
    expect(r.bytes_per_token_per_layer).toBe(777);
  });
});
```

- [ ] **Step 5.2: 跑测试，确认 FAIL（kvPerTokenPerLayer 不存在）**

Run: `pnpm test tests/kv-formulas.test.ts`
Expected: 5 new fail.

- [ ] **Step 5.3: 在 `src/lib/kv-formulas.ts` 末尾追加公共 API**

```ts
import type { AttentionKind } from './schema';

export interface KvFormulaResult {
  bytes_per_token_per_layer: number;
  source: 'formula' | 'override' | 'custom';
  attention: AttentionKind | 'custom';
  notes?: string;
}

export function kvPerTokenPerLayer(model: Model, quant: QuantLevel): KvFormulaResult {
  const override = model.kv_cache.override_bytes_per_token_per_layer[quant];
  const customKind = model.kv_cache.custom_attention_kind;

  if (customKind != null) {
    if (override == null) {
      throw new Error(
        `kvPerTokenPerLayer: custom_attention_kind="${customKind}" requires override_bytes_per_token_per_layer.${quant}`,
      );
    }
    return {
      bytes_per_token_per_layer: override,
      source: 'custom',
      attention: 'custom',
      notes: model.kv_cache.notes_en || undefined,
    };
  }

  if (override != null) {
    return {
      bytes_per_token_per_layer: override,
      source: 'override',
      attention: model.architecture.attention,
      notes: model.kv_cache.notes_en || undefined,
    };
  }

  return {
    bytes_per_token_per_layer: kvBytesPerTokenPerLayer(model.architecture, quant),
    source: 'formula',
    attention: model.architecture.attention,
  };
}
```

注意：`AttentionKind` 已在 `schema.ts` 中 export，不要重复定义。

- [ ] **Step 5.4: 跑测试**

Run: `pnpm test`
Expected: 全部 PASS。

- [ ] **Step 5.5: Commit**

```bash
git add src/lib/kv-formulas.ts tests/kv-formulas.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(kv): public kvPerTokenPerLayer API with override + custom dispatch (M2 task 5)"
```

---

## Task 6: context-tiers.ts — 标准档位 + per-token KV 表

**Files:**
- Create: `src/lib/context-tiers.ts`
- Create: `tests/context-tiers.test.ts`

接口：

```ts
export const CONTEXT_TIERS = [1_000, 10_000, 50_000, 100_000, 200_000, 500_000, 1_000_000] as const;

export interface KvTableRow {
  context_tokens: number | 'per_token';
  fp16_bytes: number;
  fp8_bytes: number;
  int4_bytes: number;
}

export function buildKvTable(model: Model): KvTableRow[];
```

`buildKvTable` 逻辑：
- 第 1 行：`context_tokens: 'per_token'`，3 列分别 = `kvPerTokenPerLayer(model, q).bytes_per_token_per_layer × num_layers`（即"每 token 在所有层加起来的 KV"）
- 后续 7 行：`context_tokens: tier`，3 列 = `per_token × tier`（batch=1）

- [ ] **Step 6.1: 写失败测试**

```ts
// tests/context-tiers.test.ts
import { describe, it, expect } from 'vitest';
import { buildKvTable, CONTEXT_TIERS } from '../src/lib/context-tiers';
import type { Model } from '../src/lib/schema';

const gqaModel: Model = {
  slug: 'gqa-test',
  family: 'test',
  display_name: 'GQA Test',
  release_date: '2026-01-01',
  license: 'mit',
  hf_repo: 'test/gqa',
  homepage: '',
  i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
  external_links: { raschka_gallery: '', hf_blog: '', paper: '' },
  architecture: {
    type: 'dense',
    attention: 'gqa',
    num_layers: 32,
    hidden_size: 4096,
    intermediate_size: 14336,
    num_attention_heads: 32,
    num_kv_heads: 8,
    head_dim: 128,
    vocab_size: 128256,
    max_position_embeddings: 131072,
    tie_word_embeddings: false,
  },
  params: { total: 8000000000, active: 8000000000, embedding: 525336576 },
  kv_cache: {
    override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null },
    custom_attention_kind: null,
    source: '',
    notes_zh: '',
    notes_en: '',
  },
  activation_overhead: { override_gb_per_card: null },
  deployment_recipes: [],
  sources: [{ kind: 'huggingface_config', url: 'https://x/config.json', fetched_at: '2026-04-28' }],
};

describe('buildKvTable', () => {
  it('returns 1 (per_token) + 7 (tiers) = 8 rows', () => {
    const rows = buildKvTable(gqaModel);
    expect(rows).toHaveLength(8);
    expect(rows[0]!.context_tokens).toBe('per_token');
  });

  it('per-token row = formula × num_layers (all layers stacked)', () => {
    const rows = buildKvTable(gqaModel);
    // GQA fp16: 2 × 8 × 128 × 2 = 4096 bytes/token/layer × 32 layers = 131072 bytes/token
    expect(rows[0]!.fp16_bytes).toBe(131072);
    expect(rows[0]!.fp8_bytes).toBe(65536);
    expect(rows[0]!.int4_bytes).toBe(32768);
  });

  it('tier row = per_token × context_tokens', () => {
    const rows = buildKvTable(gqaModel);
    const oneK = rows.find((r) => r.context_tokens === 1_000);
    expect(oneK).toBeDefined();
    expect(oneK!.fp16_bytes).toBe(131072 * 1000);
  });

  it('CONTEXT_TIERS covers 1K–1M', () => {
    expect(CONTEXT_TIERS).toEqual([1_000, 10_000, 50_000, 100_000, 200_000, 500_000, 1_000_000]);
  });

  it('row order: per_token, then tiers ascending', () => {
    const rows = buildKvTable(gqaModel);
    const orderedTiers = rows.slice(1).map((r) => r.context_tokens);
    expect(orderedTiers).toEqual([...CONTEXT_TIERS]);
  });
});
```

- [ ] **Step 6.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/context-tiers.test.ts`
Expected: 模块找不到。

- [ ] **Step 6.3: 实现 `src/lib/context-tiers.ts`**

```ts
import type { Model, QuantLevel } from './schema';
import { kvPerTokenPerLayer } from './kv-formulas';

export const CONTEXT_TIERS = [1_000, 10_000, 50_000, 100_000, 200_000, 500_000, 1_000_000] as const;
export type ContextTier = (typeof CONTEXT_TIERS)[number];

export interface KvTableRow {
  context_tokens: number | 'per_token';
  fp16_bytes: number;
  fp8_bytes: number;
  int4_bytes: number;
}

const QUANTS: readonly QuantLevel[] = ['fp16', 'fp8', 'int4'];

export function buildKvTable(model: Model): KvTableRow[] {
  const numLayers = model.architecture.num_layers;
  const perTokenTotalByQuant = new Map<QuantLevel, number>();
  for (const q of QUANTS) {
    const r = kvPerTokenPerLayer(model, q);
    perTokenTotalByQuant.set(q, r.bytes_per_token_per_layer * numLayers);
  }

  const perTokenRow: KvTableRow = {
    context_tokens: 'per_token',
    fp16_bytes: perTokenTotalByQuant.get('fp16')!,
    fp8_bytes: perTokenTotalByQuant.get('fp8')!,
    int4_bytes: perTokenTotalByQuant.get('int4')!,
  };

  const tierRows: KvTableRow[] = CONTEXT_TIERS.map((tier) => ({
    context_tokens: tier,
    fp16_bytes: perTokenTotalByQuant.get('fp16')! * tier,
    fp8_bytes: perTokenTotalByQuant.get('fp8')! * tier,
    int4_bytes: perTokenTotalByQuant.get('int4')! * tier,
  }));

  return [perTokenRow, ...tierRows];
}
```

- [ ] **Step 6.4: 跑测试**

Run: `pnpm test`
Expected: 全部 PASS。

- [ ] **Step 6.5: Commit**

```bash
git add src/lib/context-tiers.ts tests/context-tiers.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(context-tiers): per-token + 1K-1M KV table builder (M2 task 6)"
```

---

## Task 7: weights.ts — 模型总权重 bytes

**Files:**
- Create: `src/lib/weights.ts`
- Create: `tests/weights.test.ts`

接口：

```ts
export function totalWeightBytes(
  model: Model,
  weightQuant: QuantLevel,
  activationOverheadRatio?: number,  // default 0.10
): number;
```

公式（spec §3.5）：
```
weight_bytes = total_params × bytes_per_elem(weightQuant) × (1 + activationOverheadRatio)
```

（注意是 `total_params` 不是 `active`，因为 MoE 即使每 token 只激活 k 个专家，全部专家权重都得驻留显存。）

- [ ] **Step 7.1: 写失败测试**

```ts
// tests/weights.test.ts
import { describe, it, expect } from 'vitest';
import { totalWeightBytes } from '../src/lib/weights';
import type { Model } from '../src/lib/schema';

function makeModel(total: number, active: number = total): Model {
  return {
    slug: 'wtest',
    family: 't',
    display_name: 'T',
    release_date: '2026-01-01',
    license: 'mit',
    hf_repo: 't/t',
    homepage: '',
    i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
    external_links: { raschka_gallery: '', hf_blog: '', paper: '' },
    architecture: {
      type: total > active ? 'moe' : 'dense',
      attention: 'gqa',
      num_layers: 32,
      hidden_size: 4096,
      intermediate_size: 14336,
      num_attention_heads: 32,
      num_kv_heads: 8,
      head_dim: 128,
      vocab_size: 128256,
      max_position_embeddings: 131072,
      tie_word_embeddings: false,
      ...(total > active
        ? { moe: { num_experts: 8, num_experts_per_token: 2, num_shared_experts: 0, expert_intermediate_size: 14336, first_k_dense_replace: 0 } }
        : {}),
    },
    params: { total, active, embedding: 1000 },
    kv_cache: {
      override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null },
      custom_attention_kind: null,
      source: '',
      notes_zh: '',
      notes_en: '',
    },
    activation_overhead: { override_gb_per_card: null },
    deployment_recipes: [],
    sources: [{ kind: 'huggingface_config', url: 'https://x/config.json', fetched_at: '2026-04-28' }],
  };
}

describe('totalWeightBytes', () => {
  it('dense fp16: total × 2 × 1.10', () => {
    // 8B × 2 × 1.10 = 17.6B
    expect(totalWeightBytes(makeModel(8_000_000_000), 'fp16')).toBeCloseTo(17_600_000_000, -3);
  });

  it('dense fp8: total × 1 × 1.10', () => {
    expect(totalWeightBytes(makeModel(8_000_000_000), 'fp8')).toBeCloseTo(8_800_000_000, -3);
  });

  it('dense int4: total × 0.5 × 1.10', () => {
    expect(totalWeightBytes(makeModel(8_000_000_000), 'int4')).toBeCloseTo(4_400_000_000, -3);
  });

  it('MoE uses TOTAL params (not active) — 671B model loads all experts', () => {
    // MoE 671B fp8 → 671B × 1 × 1.10
    expect(totalWeightBytes(makeModel(671_000_000_000, 37_000_000_000), 'fp8'))
      .toBeCloseTo(738_100_000_000, -5);
  });

  it('custom activationOverheadRatio respected', () => {
    expect(totalWeightBytes(makeModel(1_000_000_000), 'fp16', 0.0))
      .toBe(2_000_000_000);
    expect(totalWeightBytes(makeModel(1_000_000_000), 'fp16', 0.5))
      .toBe(3_000_000_000);
  });
});
```

- [ ] **Step 7.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/weights.test.ts`
Expected: 模块找不到。

- [ ] **Step 7.3: 实现 `src/lib/weights.ts`**

```ts
import type { Model, QuantLevel } from './schema';
import { bytesPerElem } from './quant';

export const DEFAULT_ACTIVATION_OVERHEAD_RATIO = 0.10;

export function totalWeightBytes(
  model: Model,
  weightQuant: QuantLevel,
  activationOverheadRatio: number = DEFAULT_ACTIVATION_OVERHEAD_RATIO,
): number {
  const bpe = bytesPerElem(weightQuant);
  return model.params.total * bpe * (1 + activationOverheadRatio);
}
```

- [ ] **Step 7.4: 跑测试**

Run: `pnpm test`
Expected: 全部 PASS。

- [ ] **Step 7.5: Commit**

```bash
git add src/lib/weights.ts tests/weights.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(weights): total weight bytes with activation overhead ratio (M2 task 7)"
```

---

## Task 8: weights.ts — Per-card 切分（dense + MoE）

**Files:**
- Modify: `src/lib/weights.ts`
- Modify: `tests/weights.test.ts`

接口：

```ts
export interface ParallelismPlan {
  num_cards: number;
  TP: number;
  EP: number;
  DP: number;
}

export function perCardWeightBytes(
  model: Model,
  weightQuant: QuantLevel,
  plan: ParallelismPlan,
  activationOverheadRatio?: number,
): number;
```

切分策略（spec §3.6 简化版，MVP 用比例近似而非逐参数计数）：
- 设 `total = totalWeightBytes(model, weightQuant, ratio)`
- Dense：`per_card = total / TP`（DP 不切单卡权重，DP 是复制）
- MoE：把 `total` 拆成「专家部分」`expert_share = (intermediate_size_total_for_experts) / hidden_total` 与「非专家部分」`other_share = 1 - expert_share`。
  - `expert_share` 估算：`(num_experts × expert_intermediate_size × hidden_size × 2 × num_layers_with_experts) / total_params` —— 这个准确算法要遍历层结构，MVP 简化为：用 schema 给出的 `active / total` 反推「每 token 激活权重比」`r = active / total`，则 `expert_share ≈ 1 - r × (num_experts / num_experts_per_token)` 是错的。

  正确简化：
  - `experts_layers = num_layers - first_k_dense_replace`
  - `experts_total_params ≈ num_experts × (3 × expert_intermediate_size × hidden_size) × experts_layers`（3 = gate/up/down for SwiGLU）
  - `expert_share = experts_total_params × bpe × (1 + ratio) / total_bytes`
  - 取 `clamp(expert_share, 0, 1)` 防数值问题。
  - `other_bytes = total × (1 - expert_share)`，按 TP 切：`other_per_card = other_bytes / TP`
  - `expert_bytes = total × expert_share`，按 EP × TP 切：`expert_per_card = expert_bytes / (EP × TP)`
  - `per_card = other_per_card + expert_per_card`
- 当 `EP > 1` 但模型不是 MoE → throw（约束错误，由 parallelism.ts 校验，但本函数也防御）。

- [ ] **Step 8.1: 写失败测试**

追加：

```ts
import { perCardWeightBytes, type ParallelismPlan } from '../src/lib/weights';

describe('perCardWeightBytes · dense', () => {
  it('TP=1 → full weight on one card', () => {
    const m = makeModel(8_000_000_000);
    const plan: ParallelismPlan = { num_cards: 1, TP: 1, EP: 1, DP: 1 };
    // 8B × 2 × 1.10 = 17.6B
    expect(perCardWeightBytes(m, 'fp16', plan)).toBeCloseTo(17_600_000_000, -3);
  });

  it('TP=8 → 1/8 of total', () => {
    const m = makeModel(8_000_000_000);
    const plan: ParallelismPlan = { num_cards: 8, TP: 8, EP: 1, DP: 1 };
    expect(perCardWeightBytes(m, 'fp16', plan)).toBeCloseTo(2_200_000_000, -3);
  });

  it('DP duplicates, does not shrink per-card', () => {
    const m = makeModel(8_000_000_000);
    const plan: ParallelismPlan = { num_cards: 2, TP: 1, EP: 1, DP: 2 };
    // Same as TP=1 case
    expect(perCardWeightBytes(m, 'fp16', plan)).toBeCloseTo(17_600_000_000, -3);
  });
});

describe('perCardWeightBytes · MoE', () => {
  it('EP=1 TP=8: behaves like dense (everything on every TP shard)', () => {
    const m = makeModel(671_000_000_000, 37_000_000_000);
    const plan: ParallelismPlan = { num_cards: 8, TP: 8, EP: 1, DP: 1 };
    // total fp8 = 671B × 1 × 1.10 = 738.1B; per card ≈ 92.3B
    expect(perCardWeightBytes(m, 'fp8', plan)).toBeCloseTo(92_262_500_000, -8);
  });

  it('EP=8 TP=1: experts split 8 ways, non-experts replicated', () => {
    const m = makeModel(671_000_000_000, 37_000_000_000);
    const plan: ParallelismPlan = { num_cards: 8, TP: 1, EP: 8, DP: 1 };
    // expert share ≈ very high (>90%) → per-card weight much smaller than dense scenario
    const out = perCardWeightBytes(m, 'fp8', plan);
    const dense = 671_000_000_000 * 1 * 1.10;
    expect(out).toBeLessThan(dense);
  });

  it('EP=8 TP=8 (within-expert TP): experts split 64 ways', () => {
    const m = makeModel(671_000_000_000, 37_000_000_000);
    const epOnly: ParallelismPlan = { num_cards: 8, TP: 1, EP: 8, DP: 1 };
    const epAndTp: ParallelismPlan = { num_cards: 64, TP: 8, EP: 8, DP: 1 };
    expect(perCardWeightBytes(m, 'fp8', epAndTp))
      .toBeLessThan(perCardWeightBytes(m, 'fp8', epOnly));
  });

  it('throws when EP>1 on a dense model', () => {
    const m = makeModel(8_000_000_000);
    const plan: ParallelismPlan = { num_cards: 8, TP: 1, EP: 8, DP: 1 };
    expect(() => perCardWeightBytes(m, 'fp16', plan)).toThrow(/EP.*MoE/i);
  });
});
```

- [ ] **Step 8.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/weights.test.ts`

- [ ] **Step 8.3: 在 `src/lib/weights.ts` 末尾追加**

```ts
export interface ParallelismPlan {
  num_cards: number;
  TP: number;
  EP: number;
  DP: number;
}

function moeExpertShare(model: Model, weightQuant: QuantLevel, ratio: number): number {
  const moe = model.architecture.moe;
  if (!moe) return 0;
  const expertsLayers = model.architecture.num_layers - moe.first_k_dense_replace;
  // SwiGLU: gate + up + down = 3 matrices per FFN
  const expertParamsApprox =
    moe.num_experts * 3 * moe.expert_intermediate_size * model.architecture.hidden_size * expertsLayers;
  const expertBytes = expertParamsApprox * bytesPerElem(weightQuant) * (1 + ratio);
  const total = totalWeightBytes(model, weightQuant, ratio);
  if (total === 0) return 0;
  const share = expertBytes / total;
  return Math.max(0, Math.min(1, share));
}

export function perCardWeightBytes(
  model: Model,
  weightQuant: QuantLevel,
  plan: ParallelismPlan,
  activationOverheadRatio: number = DEFAULT_ACTIVATION_OVERHEAD_RATIO,
): number {
  if (plan.EP > 1 && model.architecture.type !== 'moe') {
    throw new Error(`perCardWeightBytes: EP=${plan.EP} only valid for MoE models`);
  }
  const total = totalWeightBytes(model, weightQuant, activationOverheadRatio);

  if (model.architecture.type === 'dense' || plan.EP === 1) {
    // Dense, OR MoE with EP=1 (all experts on every TP shard, treat like dense for splitting)
    return total / plan.TP;
  }

  // MoE with EP > 1
  const share = moeExpertShare(model, weightQuant, activationOverheadRatio);
  const expertBytes = total * share;
  const otherBytes = total * (1 - share);
  return otherBytes / plan.TP + expertBytes / (plan.EP * plan.TP);
}
```

- [ ] **Step 8.4: 跑测试**

Run: `pnpm test`
Expected: 全部 PASS。

- [ ] **Step 8.5: Commit**

```bash
git add src/lib/weights.ts tests/weights.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(weights): per-card weight split for dense + MoE EP/TP (M2 task 8)"
```

---

## Task 9: parallelism.ts — TP/EP/DP 约束校验

**Files:**
- Create: `src/lib/parallelism.ts`
- Create: `tests/parallelism.test.ts`

接口：

```ts
export interface ParallelismIssue {
  code: 'world_size_mismatch' | 'world_size_exceeds_cards'
      | 'ep_exceeds_experts' | 'ep_on_non_moe'
      | 'tp_exceeds_heads' | 'tp_exceeds_kv_heads'
      | 'tp_not_divisor_of_heads' | 'ep_not_divisor_of_experts';
  message: string;
}

export function validateParallelism(model: Model, plan: ParallelismPlan): ParallelismIssue[];
```

约束规则（spec §3.6）：
- `TP × EP × DP === num_cards`
- `EP ≤ num_experts`（仅 MoE）
- `EP > 1` 仅 MoE 允许
- 一般 attention：`TP ≤ num_attention_heads` 且必须整除
- GQA：`TP ≤ num_kv_heads` 且必须整除 `num_kv_heads`
- MLA：`TP ≤ num_attention_heads` 且必须整除（MLA 的 head 切分逻辑特殊但维度上限仍是 num_attention_heads）
- MoE 时 `EP` 必须整除 `num_experts`

返回所有违反项的列表（空 = 合法）。这是用来给 UI 显示的，所以 message 必须 actionable。

- [ ] **Step 9.1: 写失败测试**

```ts
// tests/parallelism.test.ts
import { describe, it, expect } from 'vitest';
import { validateParallelism } from '../src/lib/parallelism';
import type { ParallelismPlan } from '../src/lib/weights';
import type { Model } from '../src/lib/schema';

// reuse a make-model helper similar to weights test
function denseModel(): Model {
  return {
    slug: 'dense', family: 'd', display_name: 'D', release_date: '2026-01-01',
    license: 'mit', hf_repo: 'd/d', homepage: '',
    i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
    external_links: { raschka_gallery: '', hf_blog: '', paper: '' },
    architecture: {
      type: 'dense', attention: 'gqa',
      num_layers: 32, hidden_size: 4096, intermediate_size: 14336,
      num_attention_heads: 32, num_kv_heads: 8, head_dim: 128,
      vocab_size: 128256, max_position_embeddings: 131072, tie_word_embeddings: false,
    },
    params: { total: 8000000000, active: 8000000000, embedding: 1000 },
    kv_cache: { override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null }, custom_attention_kind: null, source: '', notes_zh: '', notes_en: '' },
    activation_overhead: { override_gb_per_card: null },
    deployment_recipes: [],
    sources: [{ kind: 'huggingface_config', url: 'https://x/config.json', fetched_at: '2026-04-28' }],
  };
}

function moeModel(numExperts: number = 256): Model {
  const m = denseModel();
  return {
    ...m,
    architecture: {
      ...m.architecture,
      type: 'moe',
      attention: 'mla',
      num_attention_heads: 128,
      num_kv_heads: 128,
      mla: { kv_lora_rank: 512, qk_rope_head_dim: 64, qk_nope_head_dim: 128, v_head_dim: 128 },
      moe: { num_experts: numExperts, num_experts_per_token: 8, num_shared_experts: 1, expert_intermediate_size: 2048, first_k_dense_replace: 3 },
    },
    params: { total: 671000000000, active: 37000000000, embedding: 1000 },
  };
}

describe('validateParallelism · happy paths', () => {
  it('dense TP=8 EP=1 DP=1 num_cards=8 → valid', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 8, TP: 8, EP: 1, DP: 1 });
    expect(issues).toEqual([]);
  });

  it('MoE TP=8 EP=8 DP=1 num_cards=64 → valid', () => {
    const issues = validateParallelism(moeModel(), { num_cards: 64, TP: 8, EP: 8, DP: 1 });
    expect(issues).toEqual([]);
  });
});

describe('validateParallelism · violations', () => {
  it('world_size mismatch with num_cards', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 8, TP: 4, EP: 1, DP: 1 });
    expect(issues.map((i) => i.code)).toContain('world_size_mismatch');
  });

  it('EP > 1 on dense rejects', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 8, TP: 1, EP: 8, DP: 1 });
    expect(issues.map((i) => i.code)).toContain('ep_on_non_moe');
  });

  it('EP > num_experts rejects', () => {
    const issues = validateParallelism(moeModel(4), { num_cards: 8, TP: 1, EP: 8, DP: 1 });
    expect(issues.map((i) => i.code)).toContain('ep_exceeds_experts');
  });

  it('EP not dividing num_experts rejects', () => {
    const issues = validateParallelism(moeModel(7), { num_cards: 7, TP: 1, EP: 7, DP: 1 });
    // 7 divides 7, so this passes; do explicit non-divisor case:
    const issues2 = validateParallelism(moeModel(10), { num_cards: 4, TP: 1, EP: 4, DP: 1 });
    expect(issues2.map((i) => i.code)).toContain('ep_not_divisor_of_experts');
  });

  it('TP > num_kv_heads on GQA rejects', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 16, TP: 16, EP: 1, DP: 1 });
    expect(issues.map((i) => i.code)).toContain('tp_exceeds_kv_heads');
  });

  it('TP not dividing num_kv_heads on GQA rejects', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 3, TP: 3, EP: 1, DP: 1 });
    expect(issues.map((i) => i.code)).toContain('tp_not_divisor_of_heads');
  });

  it('TP > num_attention_heads on MHA rejects', () => {
    const m = denseModel();
    m.architecture.attention = 'mha';
    m.architecture.num_kv_heads = 32;
    const issues = validateParallelism(m, { num_cards: 64, TP: 64, EP: 1, DP: 1 });
    expect(issues.map((i) => i.code)).toContain('tp_exceeds_heads');
  });
});
```

- [ ] **Step 9.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/parallelism.test.ts`

- [ ] **Step 9.3: 实现 `src/lib/parallelism.ts`**

```ts
import type { Model } from './schema';
import type { ParallelismPlan } from './weights';

export type ParallelismIssueCode =
  | 'world_size_mismatch'
  | 'world_size_exceeds_cards'
  | 'ep_exceeds_experts'
  | 'ep_on_non_moe'
  | 'ep_not_divisor_of_experts'
  | 'tp_exceeds_heads'
  | 'tp_exceeds_kv_heads'
  | 'tp_not_divisor_of_heads';

export interface ParallelismIssue {
  code: ParallelismIssueCode;
  message: string;
}

export function validateParallelism(model: Model, plan: ParallelismPlan): ParallelismIssue[] {
  const issues: ParallelismIssue[] = [];
  const worldSize = plan.TP * plan.EP * plan.DP;

  if (worldSize !== plan.num_cards) {
    issues.push({
      code: 'world_size_mismatch',
      message: `TP × EP × DP (${plan.TP} × ${plan.EP} × ${plan.DP} = ${worldSize}) must equal num_cards (${plan.num_cards})`,
    });
  }
  if (worldSize > plan.num_cards) {
    issues.push({
      code: 'world_size_exceeds_cards',
      message: `world_size ${worldSize} exceeds num_cards ${plan.num_cards}`,
    });
  }

  // EP checks
  if (plan.EP > 1 && model.architecture.type !== 'moe') {
    issues.push({
      code: 'ep_on_non_moe',
      message: `EP=${plan.EP} > 1 only allowed for MoE models, got ${model.architecture.type}`,
    });
  }
  if (model.architecture.moe) {
    const ne = model.architecture.moe.num_experts;
    if (plan.EP > ne) {
      issues.push({
        code: 'ep_exceeds_experts',
        message: `EP (${plan.EP}) cannot exceed num_experts (${ne})`,
      });
    }
    if (plan.EP > 1 && ne % plan.EP !== 0) {
      issues.push({
        code: 'ep_not_divisor_of_experts',
        message: `EP (${plan.EP}) must divide num_experts (${ne})`,
      });
    }
  }

  // TP checks
  const tpHeadCap = model.architecture.attention === 'gqa'
    ? model.architecture.num_kv_heads
    : model.architecture.num_attention_heads;
  const tpHeadCapName = model.architecture.attention === 'gqa' ? 'num_kv_heads' : 'num_attention_heads';

  if (plan.TP > tpHeadCap) {
    issues.push({
      code: model.architecture.attention === 'gqa' ? 'tp_exceeds_kv_heads' : 'tp_exceeds_heads',
      message: `TP (${plan.TP}) exceeds ${tpHeadCapName} (${tpHeadCap})`,
    });
  } else if (tpHeadCap % plan.TP !== 0) {
    issues.push({
      code: 'tp_not_divisor_of_heads',
      message: `TP (${plan.TP}) must divide ${tpHeadCapName} (${tpHeadCap})`,
    });
  }

  return issues;
}
```

- [ ] **Step 9.4: 跑测试**

Run: `pnpm test`
Expected: 全部 PASS。

- [ ] **Step 9.5: Commit**

```bash
git add src/lib/parallelism.ts tests/parallelism.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(parallelism): TP/EP/DP constraint validator with issue codes (M2 task 9)"
```

---

## Task 10: gpu-budget.ts — Per-card KV 预算

**Files:**
- Create: `src/lib/gpu-budget.ts`
- Create: `tests/gpu-budget.test.ts`

接口：

```ts
export type FrameworkName = 'vllm' | 'sglang' | 'trtllm';

export interface BudgetInputs {
  model: Model;
  gpu: GPU;
  plan: ParallelismPlan;
  weightQuant: QuantLevel;
  framework: FrameworkName;
  memUtil?: number;                       // default 0.85
  activationOverheadRatio?: number;       // default 0.10
  perCardActivationOverheadGb?: number;   // default 2.0 (估算; UI 后续可调)
}

export interface BudgetBreakdown {
  per_card_total_bytes: number;
  per_card_after_util_bytes: number;
  per_card_weight_bytes: number;
  per_card_runtime_overhead_bytes: number;
  per_card_activation_overhead_bytes: number;
  per_card_kv_budget_bytes: number;       // 可能为负（OOM warning）
  cluster_kv_total_bytes: number;
  fits: boolean;
}

export const DEFAULT_MEM_UTIL = 0.85;
export const DEFAULT_PER_CARD_ACTIVATION_OVERHEAD_GB = 2.0;

export function computeBudget(inputs: BudgetInputs): BudgetBreakdown;
```

公式（spec §3.7）：
```
per_card_total = gpu.memory.capacity_gb × 1024^3
per_card_after_util = per_card_total × memUtil
per_card_weight = perCardWeightBytes(model, wq, plan, ratio)
runtime = gpu.runtime_overhead_gb[framework] × 1024^3
activation = perCardActivationOverheadGb × 1024^3
per_card_kv_budget = per_card_after_util - per_card_weight - runtime - activation
cluster_kv_total = max(per_card_kv_budget, 0) × num_cards
fits = per_card_kv_budget > 0
```

- [ ] **Step 10.1: 写失败测试**

```ts
// tests/gpu-budget.test.ts
import { describe, it, expect } from 'vitest';
import { computeBudget, DEFAULT_MEM_UTIL } from '../src/lib/gpu-budget';
import type { GPU, Model } from '../src/lib/schema';
import type { ParallelismPlan } from '../src/lib/weights';

const h200: GPU = {
  slug: 'h200-141gb', display_name: 'H200', form_factor: 'sxm5', release_date: '2024-Q4',
  memory: { capacity_gb: 141, type: 'HBM3e', bandwidth_tb_s: 4.8 },
  compute: { fp16_tflops: 1979, fp8_tflops: 3958, fp4_tflops: null },
  interconnect: { intra_node: 'nvlink-4', topology: 'nvl8', inter_node: 'infiniband-ndr' },
  power_w: 700, typical_cluster_unit: 8,
  runtime_overhead_gb: { vllm: 4.0, sglang: 3.5, trtllm: 5.0 },
  i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
};

function smallModel(): Model {
  return {
    slug: 's', family: 's', display_name: 'S', release_date: '2026-01-01',
    license: 'mit', hf_repo: 's/s', homepage: '',
    i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
    external_links: { raschka_gallery: '', hf_blog: '', paper: '' },
    architecture: { type: 'dense', attention: 'gqa', num_layers: 32, hidden_size: 4096, intermediate_size: 14336, num_attention_heads: 32, num_kv_heads: 8, head_dim: 128, vocab_size: 128256, max_position_embeddings: 131072, tie_word_embeddings: false },
    params: { total: 8_000_000_000, active: 8_000_000_000, embedding: 1000 },
    kv_cache: { override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null }, custom_attention_kind: null, source: '', notes_zh: '', notes_en: '' },
    activation_overhead: { override_gb_per_card: null },
    deployment_recipes: [],
    sources: [{ kind: 'huggingface_config', url: 'https://x/config.json', fetched_at: '2026-04-28' }],
  };
}

const GiB = 1024 ** 3;

describe('computeBudget', () => {
  const plan: ParallelismPlan = { num_cards: 1, TP: 1, EP: 1, DP: 1 };

  it('total per-card bytes = capacity_gb × 1024^3', () => {
    const b = computeBudget({ model: smallModel(), gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm' });
    expect(b.per_card_total_bytes).toBe(141 * GiB);
  });

  it('after_util uses default 0.85', () => {
    const b = computeBudget({ model: smallModel(), gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm' });
    expect(b.per_card_after_util_bytes).toBeCloseTo(141 * GiB * DEFAULT_MEM_UTIL, -3);
  });

  it('runtime overhead taken from selected framework', () => {
    const vllm = computeBudget({ model: smallModel(), gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm' });
    const sglang = computeBudget({ model: smallModel(), gpu: h200, plan, weightQuant: 'fp16', framework: 'sglang' });
    expect(vllm.per_card_runtime_overhead_bytes).toBe(4.0 * GiB);
    expect(sglang.per_card_runtime_overhead_bytes).toBe(3.5 * GiB);
  });

  it('per_card_kv_budget = after_util - weight - runtime - activation', () => {
    const b = computeBudget({ model: smallModel(), gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm' });
    const expected =
      b.per_card_after_util_bytes
      - b.per_card_weight_bytes
      - b.per_card_runtime_overhead_bytes
      - b.per_card_activation_overhead_bytes;
    expect(b.per_card_kv_budget_bytes).toBeCloseTo(expected, -3);
  });

  it('cluster_kv_total = per_card × num_cards (when fits)', () => {
    const plan8: ParallelismPlan = { num_cards: 8, TP: 8, EP: 1, DP: 1 };
    const b = computeBudget({ model: smallModel(), gpu: h200, plan: plan8, weightQuant: 'fp16', framework: 'vllm' });
    expect(b.cluster_kv_total_bytes).toBeCloseTo(b.per_card_kv_budget_bytes * 8, -3);
  });

  it('fits=false when budget negative (OOM)', () => {
    // 100B model fp16 on single H200 → way too big
    const big: Model = { ...smallModel(), params: { total: 100_000_000_000, active: 100_000_000_000, embedding: 1000 } };
    const b = computeBudget({ model: big, gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm' });
    expect(b.fits).toBe(false);
    expect(b.cluster_kv_total_bytes).toBe(0); // clamped to 0 when negative
  });

  it('memUtil override respected', () => {
    const b = computeBudget({ model: smallModel(), gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm', memUtil: 0.95 });
    expect(b.per_card_after_util_bytes).toBeCloseTo(141 * GiB * 0.95, -3);
  });
});
```

- [ ] **Step 10.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/gpu-budget.test.ts`

- [ ] **Step 10.3: 实现 `src/lib/gpu-budget.ts`**

```ts
import type { Model, GPU, QuantLevel } from './schema';
import { perCardWeightBytes, type ParallelismPlan } from './weights';

export type FrameworkName = 'vllm' | 'sglang' | 'trtllm';

export const DEFAULT_MEM_UTIL = 0.85;
export const DEFAULT_PER_CARD_ACTIVATION_OVERHEAD_GB = 2.0;
const BYTES_PER_GIB = 1024 ** 3;

export interface BudgetInputs {
  model: Model;
  gpu: GPU;
  plan: ParallelismPlan;
  weightQuant: QuantLevel;
  framework: FrameworkName;
  memUtil?: number;
  activationOverheadRatio?: number;
  perCardActivationOverheadGb?: number;
}

export interface BudgetBreakdown {
  per_card_total_bytes: number;
  per_card_after_util_bytes: number;
  per_card_weight_bytes: number;
  per_card_runtime_overhead_bytes: number;
  per_card_activation_overhead_bytes: number;
  per_card_kv_budget_bytes: number;
  cluster_kv_total_bytes: number;
  fits: boolean;
}

export function computeBudget(inputs: BudgetInputs): BudgetBreakdown {
  const memUtil = inputs.memUtil ?? DEFAULT_MEM_UTIL;
  const activationGb = inputs.perCardActivationOverheadGb ?? DEFAULT_PER_CARD_ACTIVATION_OVERHEAD_GB;
  const perCardTotal = inputs.gpu.memory.capacity_gb * BYTES_PER_GIB;
  const perCardAfterUtil = perCardTotal * memUtil;
  const perCardWeight = perCardWeightBytes(
    inputs.model,
    inputs.weightQuant,
    inputs.plan,
    inputs.activationOverheadRatio,
  );
  const perCardRuntime = inputs.gpu.runtime_overhead_gb[inputs.framework] * BYTES_PER_GIB;
  const perCardActivation = activationGb * BYTES_PER_GIB;
  const perCardKv = perCardAfterUtil - perCardWeight - perCardRuntime - perCardActivation;
  const fits = perCardKv > 0;
  const clusterKv = fits ? perCardKv * inputs.plan.num_cards : 0;

  return {
    per_card_total_bytes: perCardTotal,
    per_card_after_util_bytes: perCardAfterUtil,
    per_card_weight_bytes: perCardWeight,
    per_card_runtime_overhead_bytes: perCardRuntime,
    per_card_activation_overhead_bytes: perCardActivation,
    per_card_kv_budget_bytes: perCardKv,
    cluster_kv_total_bytes: clusterKv,
    fits,
  };
}
```

- [ ] **Step 10.4: 跑测试**

Run: `pnpm test`
Expected: 全部 PASS。

- [ ] **Step 10.5: Commit**

```bash
git add src/lib/gpu-budget.ts tests/gpu-budget.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(gpu-budget): per-card KV budget formula with framework overhead (M2 task 10)"
```

---

## Task 11: gpu-budget.ts — 容量翻译（KV → sessions × context）

**Files:**
- Modify: `src/lib/gpu-budget.ts`
- Modify: `tests/gpu-budget.test.ts`

接口：

```ts
export interface CapacityScenario {
  label: 'single_long' | 'medium' | 'short_many';
  sessions: number;
  context_per_session: number;
}

export function translateCapacity(
  budget: BudgetBreakdown,
  perTokenKvBytes: number,    // for selected KV quant
): CapacityScenario[];
```

固定 3 个 scenario（spec §4.1 例子）：
- `single_long`: 1 session 能跑多长 context
- `medium`: 32 sessions @ 等量 context
- `short_many`: 1024 sessions @ 等量 context

公式：`context_per_session = floor(cluster_kv_total_bytes / (sessions × perTokenKvBytes))`

- [ ] **Step 11.1: 写失败测试**

```ts
import { translateCapacity, type BudgetBreakdown } from '../src/lib/gpu-budget';

describe('translateCapacity', () => {
  const fakeBudget: BudgetBreakdown = {
    per_card_total_bytes: 0,
    per_card_after_util_bytes: 0,
    per_card_weight_bytes: 0,
    per_card_runtime_overhead_bytes: 0,
    per_card_activation_overhead_bytes: 0,
    per_card_kv_budget_bytes: 0,
    cluster_kv_total_bytes: 568 * (1024 ** 3),  // 568 GB
    fits: true,
  };

  it('returns 3 scenarios in order', () => {
    const scenarios = translateCapacity(fakeBudget, 144 * 1024); // 144 KB/token
    expect(scenarios.map((s) => s.label)).toEqual(['single_long', 'medium', 'short_many']);
  });

  it('single_long sessions=1, context = floor(total / per_token)', () => {
    const perTok = 144 * 1024; // 144 KB
    const scenarios = translateCapacity(fakeBudget, perTok);
    const single = scenarios.find((s) => s.label === 'single_long')!;
    expect(single.sessions).toBe(1);
    expect(single.context_per_session).toBe(Math.floor((568 * 1024 ** 3) / perTok));
  });

  it('medium uses 32 sessions', () => {
    const m = translateCapacity(fakeBudget, 144 * 1024).find((s) => s.label === 'medium')!;
    expect(m.sessions).toBe(32);
  });

  it('short_many uses 1024 sessions', () => {
    const m = translateCapacity(fakeBudget, 144 * 1024).find((s) => s.label === 'short_many')!;
    expect(m.sessions).toBe(1024);
  });

  it('returns 0 context when cluster_kv_total=0 (fits=false)', () => {
    const oom: BudgetBreakdown = { ...fakeBudget, cluster_kv_total_bytes: 0, fits: false };
    const scenarios = translateCapacity(oom, 144 * 1024);
    for (const s of scenarios) {
      expect(s.context_per_session).toBe(0);
    }
  });
});
```

- [ ] **Step 11.2: 跑测试，确认 FAIL**

- [ ] **Step 11.3: 在 `src/lib/gpu-budget.ts` 末尾追加**

```ts
export interface CapacityScenario {
  label: 'single_long' | 'medium' | 'short_many';
  sessions: number;
  context_per_session: number;
}

const CAPACITY_SESSIONS: ReadonlyArray<{ label: CapacityScenario['label']; sessions: number }> = [
  { label: 'single_long', sessions: 1 },
  { label: 'medium', sessions: 32 },
  { label: 'short_many', sessions: 1024 },
];

export function translateCapacity(
  budget: BudgetBreakdown,
  perTokenKvBytes: number,
): CapacityScenario[] {
  return CAPACITY_SESSIONS.map(({ label, sessions }) => ({
    label,
    sessions,
    context_per_session: budget.cluster_kv_total_bytes > 0 && perTokenKvBytes > 0
      ? Math.floor(budget.cluster_kv_total_bytes / (sessions * perTokenKvBytes))
      : 0,
  }));
}
```

- [ ] **Step 11.4: 跑测试**

Run: `pnpm test`
Expected: PASS。

- [ ] **Step 11.5: Commit**

```bash
git add src/lib/gpu-budget.ts tests/gpu-budget.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(gpu-budget): translateCapacity emits 3 sessions × context scenarios (M2 task 11)"
```

---

## Task 12: agent-sim.ts — 多轮 KV 增长

**Files:**
- Create: `src/lib/agent-sim.ts`
- Create: `tests/agent-sim.test.ts`

接口：

```ts
export interface AgentSimInput {
  perTokenKvBytes: number;          // for selected KV quant
  rounds: number;
  inputTokensPerRound: number;
  outputTokensPerRound: number;
  prefixCacheHitRate: number;       // 0..1
  concurrentSessions: number;
}

export interface AgentSimSeries {
  round: number;
  cumulative_context_tokens: number;     // single session
  session_kv_bytes: number;              // single session
  total_kv_bytes: number;                // × concurrent
}

export interface AgentSimResult {
  series: AgentSimSeries[];              // length = rounds
  final_session_kv_bytes: number;
  final_total_kv_bytes: number;
}

export function simulateAgent(input: AgentSimInput): AgentSimResult;
```

公式（spec §4.2，简化为均匀 input/output 每轮）：
```
context_after_round_r = context_after_round_{r-1} × (1 - prefix_hit) + input_per + output_per
   ↑ 实际理解：上一轮的 context 部分被 prefix_cache 复用，未命中部分需要重新算 KV 并累入；新输入+输出全量加入

简化为单一累积变量：
context_after_0 = 0
context_after_r = (1 - prefix_hit) × context_after_{r-1} + input_per + output_per
session_kv = per_token_kv × context_after_r
```

注意：spec §4.2 写的是 `Σ_{r=1..i} [(1 - prefix_hit_rate) × prev_context + input_r + output_r]`，把它展开（input/output 每轮固定）后等价于上面的递推 —— 我们用递推实现，更直观。

- [ ] **Step 12.1: 写失败测试**

```ts
// tests/agent-sim.test.ts
import { describe, it, expect } from 'vitest';
import { simulateAgent } from '../src/lib/agent-sim';

describe('simulateAgent', () => {
  it('round 1 context = input + output', () => {
    const r = simulateAgent({
      perTokenKvBytes: 100,
      rounds: 1,
      inputTokensPerRound: 200,
      outputTokensPerRound: 800,
      prefixCacheHitRate: 0,
      concurrentSessions: 1,
    });
    expect(r.series).toHaveLength(1);
    expect(r.series[0]!.cumulative_context_tokens).toBe(1000);
    expect(r.series[0]!.session_kv_bytes).toBe(100_000);
  });

  it('prefix_cache=0 means linear accumulation', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 5,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 0,
      concurrentSessions: 1,
    });
    // round 1: 200, round 2: 400, ..., round 5: 1000
    expect(r.series.map((s) => s.cumulative_context_tokens))
      .toEqual([200, 400, 600, 800, 1000]);
  });

  it('prefix_cache=1.0 means context = input+output every round (full reuse)', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 5,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 1.0,
      concurrentSessions: 1,
    });
    // (1 - 1) × prev + 200 = 200 every round
    expect(r.series.map((s) => s.cumulative_context_tokens))
      .toEqual([200, 200, 200, 200, 200]);
  });

  it('prefix_cache=0.5 partial discount', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 3,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 0.5,
      concurrentSessions: 1,
    });
    // round 1: 0.5×0 + 200 = 200
    // round 2: 0.5×200 + 200 = 300
    // round 3: 0.5×300 + 200 = 350
    expect(r.series.map((s) => s.cumulative_context_tokens))
      .toEqual([200, 300, 350]);
  });

  it('concurrent_sessions multiplies total_kv', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 1,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 0,
      concurrentSessions: 4,
    });
    expect(r.series[0]!.session_kv_bytes).toBe(200);
    expect(r.series[0]!.total_kv_bytes).toBe(800);
    expect(r.final_total_kv_bytes).toBe(800);
  });

  it('rejects rounds < 1', () => {
    expect(() => simulateAgent({
      perTokenKvBytes: 1, rounds: 0, inputTokensPerRound: 1, outputTokensPerRound: 1,
      prefixCacheHitRate: 0, concurrentSessions: 1,
    })).toThrow(/rounds.*>= 1/);
  });

  it('rejects prefix_cache outside [0,1]', () => {
    expect(() => simulateAgent({
      perTokenKvBytes: 1, rounds: 1, inputTokensPerRound: 1, outputTokensPerRound: 1,
      prefixCacheHitRate: 1.5, concurrentSessions: 1,
    })).toThrow(/prefix.*0.*1/i);
  });
});
```

- [ ] **Step 12.2: 跑测试，确认 FAIL**

Run: `pnpm test tests/agent-sim.test.ts`

- [ ] **Step 12.3: 实现 `src/lib/agent-sim.ts`**

```ts
export interface AgentSimInput {
  perTokenKvBytes: number;
  rounds: number;
  inputTokensPerRound: number;
  outputTokensPerRound: number;
  prefixCacheHitRate: number;
  concurrentSessions: number;
}

export interface AgentSimSeries {
  round: number;
  cumulative_context_tokens: number;
  session_kv_bytes: number;
  total_kv_bytes: number;
}

export interface AgentSimResult {
  series: AgentSimSeries[];
  final_session_kv_bytes: number;
  final_total_kv_bytes: number;
}

export function simulateAgent(input: AgentSimInput): AgentSimResult {
  if (input.rounds < 1 || !Number.isInteger(input.rounds)) {
    throw new Error('simulateAgent: rounds must be an integer >= 1');
  }
  if (input.prefixCacheHitRate < 0 || input.prefixCacheHitRate > 1) {
    throw new Error('simulateAgent: prefixCacheHitRate must be in [0, 1]');
  }
  if (input.concurrentSessions < 1) {
    throw new Error('simulateAgent: concurrentSessions must be >= 1');
  }

  const perRound = input.inputTokensPerRound + input.outputTokensPerRound;
  const reuse = 1 - input.prefixCacheHitRate;

  const series: AgentSimSeries[] = [];
  let context = 0;
  for (let r = 1; r <= input.rounds; r++) {
    context = reuse * context + perRound;
    const sessionKv = context * input.perTokenKvBytes;
    series.push({
      round: r,
      cumulative_context_tokens: context,
      session_kv_bytes: sessionKv,
      total_kv_bytes: sessionKv * input.concurrentSessions,
    });
  }

  const last = series[series.length - 1]!;
  return {
    series,
    final_session_kv_bytes: last.session_kv_bytes,
    final_total_kv_bytes: last.total_kv_bytes,
  };
}
```

- [ ] **Step 12.4: 跑测试**

Run: `pnpm test`
Expected: PASS。

- [ ] **Step 12.5: Commit**

```bash
git add src/lib/agent-sim.ts tests/agent-sim.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(agent-sim): multi-round KV growth with prefix-cache + concurrency (M2 task 12)"
```

---

## Task 13: derived.ts CLI + 金标 fixture

**Files:**
- Create: `scripts/derived.ts`
- Create: `tests/fixtures/known-models.json`
- Create: `tests/derived.test.ts`
- Modify: `package.json`（加 script）
- Modify: `.gitignore`（忽略 `dist-data/`）

`derived.ts` 输出 `dist-data/derived.json`，结构：

```json
{
  "generated_at": "2026-04-28T...",
  "models": {
    "<slug>": {
      "kv_table": [...],            // buildKvTable() 输出
      "weight_bytes": {
        "fp16": 17600000000,
        "fp8": 8800000000,
        "int4": 4400000000
      },
      "kv_source": {
        "fp16": "formula" | "override" | "custom",
        "fp8": ...,
        "int4": ...
      }
    },
    ...
  }
}
```

不在 derived 中存 GPU 数据（GPU 是查询时已知，无需预计算）。

**金标 fixture** 锁定 Gemma 4 27B + DeepSeek V3.2 的 derived 数字，做回归保护：未来改公式必须解释为什么金标变。

- [ ] **Step 13.1: 修改 `.gitignore`**

追加：
```
dist-data/
```

- [ ] **Step 13.2: 修改 `package.json` scripts**

加一个 `derived` script。读现有 `package.json` 的 scripts 段，在 `validate` 之后插入：
```
    "derived": "tsx scripts/derived.ts",
```

- [ ] **Step 13.3: 写 `scripts/derived.ts`**

```ts
#!/usr/bin/env tsx
/**
 * Reads data/models/*.yaml + data/gpus/*.yaml, computes per-model derived numbers
 * (KV table + weight bytes per quant), writes dist-data/derived.json.
 *
 * Exit 0 = wrote artifact; 1 = at least one model failed; 2 = system error.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ModelSchema } from '../src/lib/schema';
import { loadAllInDir } from '../src/lib/load';
import { buildKvTable } from '../src/lib/context-tiers';
import { totalWeightBytes } from '../src/lib/weights';
import { kvPerTokenPerLayer } from '../src/lib/kv-formulas';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const MODELS_DIR = resolve(ROOT, 'data/models');
const OUT_DIR = resolve(ROOT, 'dist-data');
const OUT_FILE = resolve(OUT_DIR, 'derived.json');

interface DerivedModel {
  kv_table: ReturnType<typeof buildKvTable>;
  weight_bytes: { fp16: number; fp8: number; int4: number };
  kv_source: { fp16: string; fp8: string; int4: string };
}

function main(): void {
  const items = loadAllInDir<unknown>(MODELS_DIR);
  const out: { generated_at: string; models: Record<string, DerivedModel> } = {
    generated_at: new Date().toISOString(),
    models: {},
  };
  const failures: string[] = [];

  for (const item of items) {
    const parsed = ModelSchema.safeParse(item.data);
    if (!parsed.success) {
      failures.push(`${item.path}: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      continue;
    }
    const model = parsed.data;
    out.models[model.slug] = {
      kv_table: buildKvTable(model),
      weight_bytes: {
        fp16: totalWeightBytes(model, 'fp16'),
        fp8: totalWeightBytes(model, 'fp8'),
        int4: totalWeightBytes(model, 'int4'),
      },
      kv_source: {
        fp16: kvPerTokenPerLayer(model, 'fp16').source,
        fp8: kvPerTokenPerLayer(model, 'fp8').source,
        int4: kvPerTokenPerLayer(model, 'int4').source,
      },
    };
  }

  if (failures.length > 0) {
    for (const f of failures) console.error(`✗ ${f}`);
    process.exit(1);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + '\n', 'utf-8');
  const count = Object.keys(out.models).length;
  console.log(`✓ Wrote ${OUT_FILE} (${count} models)`);
  process.exit(0);
}

main();
```

- [ ] **Step 13.4: 写金标 fixture `tests/fixtures/known-models.json`**

按 M1 落库的两个模型（Gemma 4 27B + DeepSeek V3.2）的预期 derived 数字写。第一遍写时跑一次 `pnpm derived` 然后从 `dist-data/derived.json` 拷一份精简版（只保留 kv_table[0] per-token + weight_bytes）作为金标。

写一份起步骨架（数字会在 13.6 步骤手动填入）：

```json
{
  "gemma-4-27b": {
    "per_token_kv_fp16": 0,
    "per_token_kv_fp8": 0,
    "per_token_kv_int4": 0,
    "weight_bytes_fp16": 0,
    "weight_bytes_fp8": 0,
    "weight_bytes_int4": 0,
    "kv_source_fp16": "formula"
  },
  "deepseek-v3.2": {
    "per_token_kv_fp16": 0,
    "per_token_kv_fp8": 0,
    "per_token_kv_int4": 0,
    "weight_bytes_fp16": 0,
    "weight_bytes_fp8": 0,
    "weight_bytes_int4": 0,
    "kv_source_fp16": "formula"
  }
}
```

- [ ] **Step 13.5: 写 `tests/derived.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

describe('derived.ts CLI', () => {
  it('produces dist-data/derived.json with all models', () => {
    execFileSync('pnpm', ['derived'], { cwd: ROOT, stdio: 'pipe' });
    const out = JSON.parse(readFileSync(resolve(ROOT, 'dist-data/derived.json'), 'utf-8'));
    expect(out.models).toHaveProperty('gemma-4-27b');
    expect(out.models).toHaveProperty('deepseek-v3.2');
    expect(typeof out.generated_at).toBe('string');
  });

  it('matches known-models.json golden fixture (regression guard)', () => {
    const known = JSON.parse(
      readFileSync(resolve(__dirname, 'fixtures/known-models.json'), 'utf-8'),
    );
    const out = JSON.parse(readFileSync(resolve(ROOT, 'dist-data/derived.json'), 'utf-8'));

    for (const slug of Object.keys(known)) {
      const k = known[slug];
      const m = out.models[slug];
      expect(m, `missing model ${slug}`).toBeDefined();
      const perToken = m.kv_table[0];
      expect(perToken.context_tokens).toBe('per_token');
      expect(perToken.fp16_bytes).toBe(k.per_token_kv_fp16);
      expect(perToken.fp8_bytes).toBe(k.per_token_kv_fp8);
      expect(perToken.int4_bytes).toBe(k.per_token_kv_int4);
      expect(m.weight_bytes.fp16).toBeCloseTo(k.weight_bytes_fp16, -3);
      expect(m.weight_bytes.fp8).toBeCloseTo(k.weight_bytes_fp8, -3);
      expect(m.weight_bytes.int4).toBeCloseTo(k.weight_bytes_int4, -3);
      expect(m.kv_source.fp16).toBe(k.kv_source_fp16);
    }
  });
});
```

- [ ] **Step 13.6: 跑 `pnpm derived` 一次，从生成的 `dist-data/derived.json` 把真实数字填入金标**

Run:
```bash
pnpm derived
cat dist-data/derived.json | head -100
```
然后手动用真实生成的数字替换 `tests/fixtures/known-models.json` 中的 0 占位。

例如，应该看到：
- Gemma 4 27B（GQA, 62 layers, 16 kv_heads, head_dim=128）：
  - per-token KV fp16 = 2 × 16 × 128 × 2 × 62 = 507,904 bytes
  - per-token KV fp8 = 253,952
  - per-token KV int4 = 126,976
  - weight fp16 = 27_000_000_000 × 2 × 1.10 = 59,400,000,000
- DeepSeek V3.2（MLA, 61 layers, kv_lora_rank=512, qk_rope=64）：
  - per-token KV fp16 = (512 + 64) × 2 × 61 = 70,272 bytes
  - per-token KV fp8 = 35,136
  - per-token KV int4 = 17,568
  - weight fp16 = 671_000_000_000 × 2 × 1.10 = 1,476,200,000,000
  - kv_source: "formula"

把这些数字填入 `known-models.json`。

- [ ] **Step 13.7: 跑 `pnpm test` 确认 derived 测试通过**

Run: `pnpm test`
Expected: 全部 PASS（包括 derived.test.ts 的 2 个）。

- [ ] **Step 13.8: Commit**

```bash
git add scripts/derived.ts tests/derived.test.ts tests/fixtures/known-models.json \
        package.json .gitignore
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(derived): CLI emits dist-data/derived.json + golden regression fixture (M2 task 13)"
```

---

## Task 14: M2 收尾 — CI 接入 derived + 全量验证

**Files:**
- Modify: `.github/workflows/ci.yml`（在 validate 后加 derived）

- [ ] **Step 14.1: 修改 `.github/workflows/ci.yml`**

在 `Validate data` 步骤后追加：

```yaml
      - name: Derived
        run: pnpm derived
```

- [ ] **Step 14.2: 全量本地校验**

Run:
```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm validate
pnpm derived
```
全部 exit 0；`pnpm test` 应该跑 ~50 个测试通过（M1 的 10 + M2 的 ~40）。

- [ ] **Step 14.3: 验证文件结构**

Run:
```bash
find . -type f \( -name '*.ts' -o -name '*.json' -o -name '*.yaml' \) \
  -not -path './node_modules/*' -not -path './.superpowers/*' -not -path './.astro/*' \
  -not -path './.git/*' -not -path './dist-data/*' | sort
```
Expected：包含 `src/lib/{quant,format,kv-formulas,context-tiers,weights,parallelism,gpu-budget,agent-sim,schema,load}.ts`、`scripts/{validate,derived}.ts`、`tests/*.test.ts`、`tests/fixtures/*`。

- [ ] **Step 14.4: 验证 commit 历史**

Run: `git log --oneline | head -20`
Expected: 至少 14 个 M2 commit（含 task 1-13 + 本任务）。

- [ ] **Step 14.5: Commit**

```bash
git add .github/workflows/ci.yml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "ci: add 'pnpm derived' step to CI workflow (M2 task 14)"
```

- [ ] **Step 14.6: M2 完成提示**

输出：
```
✓ M2 核心计算库完成。
  - 8 个 src/lib 模块全部 TDD 实现
  - 50+ 测试通过
  - dist-data/derived.json 可生成（含 Gemma 4 + DeepSeek V3.2 derived 数字）
  - 金标 fixture 锁定回归
  - CI 已接入 derived 步骤

下一步：M3 静态页面 + 静态 KV 表。请重新运行 superpowers:writing-plans
       会生成 docs/superpowers/plans/<日期>-llmdex-m3-static-pages.md。
```

---

## 后续里程碑

| 里程碑 | 主要交付 | Spec 引用 |
|---|---|---|
| **M3 · 静态页面** | 首页/模型详情/GPU详情/about；静态 KV 表渲染；过滤栏；i18n 骨架 | §2 §3.4 §4.4 §7-M3 |
| **M4 · 交互 islands** | KVCalculator / AgentSimulator / ComparePanel / FeedbackButton；URL ↔ state；🚩 反馈 | §4.1–4.3 §5.2 §7-M4 |
| **M5 · 全量数据 + 上线** | 其余 9 模型 + 4 GPU YAML；HF cross-check；Giscus；Cloudflare Pages | §1.4–1.5 §5.1 第 2 层 §5.4 §7-M5 |
