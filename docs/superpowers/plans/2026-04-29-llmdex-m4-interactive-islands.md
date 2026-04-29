# LLMdex M4 · 交互 Islands 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 M2 的纯函数库 hydrate 成浏览器里能跑的交互组件 —— 模型详情页 KV/Agent 双 tab 的 `DeploymentExplorer`、对比页 `ComparePanel`、详情页 3 处 `🚩 FeedbackButton`。所有控件状态写到 URL 可分享，preset chips 一键设置。M5 之前 11 模型 MVP 的真实交互体验就在 M4 完成。

**Architecture:** 4 个 React island，全部 `client:load` 或 `client:visible` 按需 hydrate。计算逻辑直接复用 `src/lib/{kv-formulas,weights,parallelism,gpu-budget,agent-sim,format,quant,context-tiers}.ts`（M2 留下的纯函数，bundle-safe）。GPU 列表在 build 时通过 island props 注入（避免运行时 fetch）。URL 状态用 `history.replaceState` + 标准 `URLSearchParams`，与 M3 FilterBar 同模式。

**Tech Stack:** React 19、Recharts (新增依赖，约 ~80KB gz)、TypeScript strict、URLSearchParams (原生)、Vitest 单测覆盖纯函数 helpers，UI 不做 e2e（手测 + build smoke）。

**Spec reference:** §4.1 KV 计算器 + 预算面板 + preset chips + URL state、§4.2 Agent 多轮模拟器、§4.3 对比页（部署侧硬数字）、§5.2 反馈 → GitHub Issue 预填、§7-M4

**Out of scope (later milestones):**
- Giscus 评论嵌入 → M5
- triage-summary 脚本 → M5
- 其余 9 个模型 + 4 个 GPU 数据 → M5
- Cloudflare Pages 真实部署 + 自定义域名 → M5

**关键复用约定**：
- 所有 island 通过 Astro 的 `client:load` 接收 props（model + gpus）—— 不在 client 端 fetch JSON
- 共享配置存于 `src/lib/calc-presets.ts`（preset 默认值表）
- URL serialization 集中在 `src/lib/calc-url.ts`（DRY）
- island 内部状态用 React `useState` + `useEffect(URL sync)`，不引 nanostores

---

## File Structure

| 路径 | 责任 | 操作 |
|---|---|---|
| `package.json` | 加 recharts | Modify |
| `src/lib/calc-presets.ts` | preset chips 默认参数（low/balanced/high） + 解析 | Create |
| `src/lib/calc-url.ts` | encode/decode ExplorerState ↔ URLSearchParams | Create |
| `src/lib/feedback-url.ts` | 生成 GitHub Issue prefill URL | Create |
| `src/islands/DeploymentExplorer/index.tsx` | 主 island：tab 切换 + 共享控件 + 状态管理 | Create |
| `src/islands/DeploymentExplorer/SharedControls.tsx` | GPU/卡数/TP/EP/DP/quant/mem_util 控件区（两 tab 共用） | Create |
| `src/islands/DeploymentExplorer/KvCalcTab.tsx` | KV 计算器 tab：预算分项 + capacity scenarios | Create |
| `src/islands/DeploymentExplorer/AgentSimTab.tsx` | Agent 模拟器 tab：4 旋钮 + 增长曲线 + OOM compare | Create |
| `src/islands/DeploymentExplorer/PresetChips.tsx` | 3 个 preset 按钮 | Create |
| `src/islands/ComparePanel.tsx` | 对比页 island：URL-driven 模型选择 + 横向对比表 | Create |
| `src/islands/FeedbackButton.tsx` | 🚩 按钮 + 模态框 → 跳 GitHub Issue 预填 | Create |
| `src/i18n/zh.json` | 加 explorer/agent/compare/feedback 字符串 | Modify |
| `src/i18n/en.json` | 同上 | Modify |
| `src/pages/[lang]/models/[slug].astro` | 接 DeploymentExplorer + 替换 M3 占位 | Modify |
| `src/pages/[lang]/compare.astro` | 接 ComparePanel | Modify |
| `src/components/RecipeTable.astro` | 在每行加 🚩 FeedbackButton | Modify |
| `src/components/KVTable.astro` | 在右上加 🚩 FeedbackButton | Modify |
| `tests/calc-presets.test.ts` | preset 解析单测 | Create |
| `tests/calc-url.test.ts` | URL 序列化往返单测 | Create |
| `tests/feedback-url.test.ts` | issue URL 生成单测 | Create |
| `tests/build.test.ts` | 扩展：检查 hydration 标记、compare 页 | Modify |

**模块依赖图**：

```
M2 lib (kv-formulas / weights / parallelism / gpu-budget / agent-sim / format / quant / context-tiers)
        ↑                                                      ↑
        │                                                      │
src/islands/DeploymentExplorer/* ────────────────► src/lib/calc-presets, calc-url
        │                                                      │
        ▼                                                      ▼
src/pages/[lang]/models/[slug].astro              src/islands/ComparePanel.tsx
                                                              │
                                                              ▼
                                                   src/pages/[lang]/compare.astro

src/lib/feedback-url ──► src/islands/FeedbackButton ──► RecipeTable / KVTable / detail page
```

---

## Task 1: calc-presets.ts —— 三档 preset 默认值

**Files:**
- Create: `src/lib/calc-presets.ts`
- Create: `tests/calc-presets.test.ts`

接口：

```ts
export type PresetName = 'low_latency' | 'balanced' | 'high_throughput';

export interface ExplorerState {
  gpu_slug: string;
  num_cards: number;
  TP: number;
  EP: number;
  DP: number;
  weight_quant: 'fp16' | 'fp8' | 'int4';
  kv_quant: 'fp16' | 'fp8' | 'int4';
  mem_util: number;            // 0..1
  framework: 'vllm' | 'sglang' | 'trtllm';
  ctx: number;                  // 当前看的 context length
  // Agent 旋钮
  rounds: number;
  in_per: number;
  out_per: number;
  prefix_hit: number;          // 0..1
  concurrent: number;
  active_tab: 'kv' | 'agent';
}

export interface PresetInput {
  num_attention_heads: number;
  num_kv_heads: number;
  is_moe: boolean;
  num_experts: number;
  typical_cluster_unit: number;
}

export function applyPreset(name: PresetName, input: PresetInput, base: ExplorerState): ExplorerState;
```

Preset 定义（spec §4.1）：

| Preset | TP | EP | DP | batch (concurrent) | prefix_hit | num_cards |
|---|---|---|---|---|---|---|
| `low_latency` | min(num_kv_heads, typical_cluster_unit) | 1 | 1 | 1 | 0 | TP×1×1 |
| `balanced` | typical_cluster_unit | min(num_experts, typical_cluster_unit) if MoE else 1 | 1 | 8 | 0.5 | TP×EP×1 |
| `high_throughput` | floor(typical_cluster_unit/2) (min 1) | 1 | 2 | 32 | 0.8 | TP×1×DP |

注意：实际 num_cards = TP × EP × DP（约束已在 M2 parallelism 验证）。

- [ ] **Step 1.1: 写测试 `tests/calc-presets.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { applyPreset, type ExplorerState, type PresetInput } from '../src/lib/calc-presets';

const baseState: ExplorerState = {
  gpu_slug: 'h200-141gb',
  num_cards: 8,
  TP: 1, EP: 1, DP: 1,
  weight_quant: 'fp16', kv_quant: 'fp16',
  mem_util: 0.85,
  framework: 'vllm',
  ctx: 4096,
  rounds: 1, in_per: 200, out_per: 800, prefix_hit: 0, concurrent: 1,
  active_tab: 'kv',
};

const denseInput: PresetInput = {
  num_attention_heads: 32,
  num_kv_heads: 8,
  is_moe: false,
  num_experts: 0,
  typical_cluster_unit: 8,
};

const moeInput: PresetInput = {
  num_attention_heads: 128,
  num_kv_heads: 128,
  is_moe: true,
  num_experts: 256,
  typical_cluster_unit: 8,
};

describe('applyPreset · low_latency', () => {
  it('TP = min(num_kv_heads, typical_cluster_unit), EP=1, DP=1, concurrent=1', () => {
    const out = applyPreset('low_latency', denseInput, baseState);
    expect(out.TP).toBe(8);  // min(8, 8)
    expect(out.EP).toBe(1);
    expect(out.DP).toBe(1);
    expect(out.concurrent).toBe(1);
    expect(out.prefix_hit).toBe(0);
    expect(out.num_cards).toBe(8);
  });

  it('TP capped by num_kv_heads when smaller than cluster unit', () => {
    const small = { ...denseInput, num_kv_heads: 4, typical_cluster_unit: 8 };
    const out = applyPreset('low_latency', small, baseState);
    expect(out.TP).toBe(4);
    expect(out.num_cards).toBe(4);
  });
});

describe('applyPreset · balanced', () => {
  it('dense: TP = cluster unit, EP=1', () => {
    const out = applyPreset('balanced', denseInput, baseState);
    expect(out.TP).toBe(8);
    expect(out.EP).toBe(1);
    expect(out.concurrent).toBe(8);
    expect(out.prefix_hit).toBe(0.5);
    expect(out.num_cards).toBe(8);
  });

  it('MoE: EP = min(num_experts, cluster unit)', () => {
    const out = applyPreset('balanced', moeInput, baseState);
    expect(out.TP).toBe(8);
    expect(out.EP).toBe(8);  // min(256, 8)
    expect(out.num_cards).toBe(64);
  });
});

describe('applyPreset · high_throughput', () => {
  it('TP = cluster_unit/2, DP=2, concurrent=32', () => {
    const out = applyPreset('high_throughput', denseInput, baseState);
    expect(out.TP).toBe(4);
    expect(out.DP).toBe(2);
    expect(out.concurrent).toBe(32);
    expect(out.prefix_hit).toBe(0.8);
    expect(out.num_cards).toBe(8);
  });

  it('TP minimum is 1 even with cluster_unit=1', () => {
    const single = { ...denseInput, typical_cluster_unit: 1 };
    const out = applyPreset('high_throughput', single, baseState);
    expect(out.TP).toBe(1);
    expect(out.num_cards).toBe(2);
  });
});

describe('applyPreset · preserves unrelated fields', () => {
  it('keeps gpu_slug, framework, mem_util, weight_quant, kv_quant', () => {
    const custom = { ...baseState, framework: 'sglang' as const, mem_util: 0.92, weight_quant: 'fp8' as const, kv_quant: 'int4' as const };
    const out = applyPreset('balanced', denseInput, custom);
    expect(out.framework).toBe('sglang');
    expect(out.mem_util).toBe(0.92);
    expect(out.weight_quant).toBe('fp8');
    expect(out.kv_quant).toBe('int4');
  });
});
```

- [ ] **Step 1.2: 跑测试，确认 FAIL**

`pnpm test tests/calc-presets.test.ts`

- [ ] **Step 1.3: 实现 `src/lib/calc-presets.ts`**

```ts
export type PresetName = 'low_latency' | 'balanced' | 'high_throughput';

export interface ExplorerState {
  gpu_slug: string;
  num_cards: number;
  TP: number;
  EP: number;
  DP: number;
  weight_quant: 'fp16' | 'fp8' | 'int4';
  kv_quant: 'fp16' | 'fp8' | 'int4';
  mem_util: number;
  framework: 'vllm' | 'sglang' | 'trtllm';
  ctx: number;
  rounds: number;
  in_per: number;
  out_per: number;
  prefix_hit: number;
  concurrent: number;
  active_tab: 'kv' | 'agent';
}

export interface PresetInput {
  num_attention_heads: number;
  num_kv_heads: number;
  is_moe: boolean;
  num_experts: number;
  typical_cluster_unit: number;
}

export const PRESET_NAMES: PresetName[] = ['low_latency', 'balanced', 'high_throughput'];

export function applyPreset(name: PresetName, input: PresetInput, base: ExplorerState): ExplorerState {
  const cu = input.typical_cluster_unit;

  if (name === 'low_latency') {
    const TP = Math.min(input.num_kv_heads, cu);
    return { ...base, TP, EP: 1, DP: 1, concurrent: 1, prefix_hit: 0, num_cards: TP };
  }

  if (name === 'balanced') {
    const TP = cu;
    const EP = input.is_moe ? Math.min(input.num_experts, cu) : 1;
    const DP = 1;
    return { ...base, TP, EP, DP, concurrent: 8, prefix_hit: 0.5, num_cards: TP * EP * DP };
  }

  // high_throughput
  const TP = Math.max(1, Math.floor(cu / 2));
  const EP = 1;
  const DP = 2;
  return { ...base, TP, EP, DP, concurrent: 32, prefix_hit: 0.8, num_cards: TP * EP * DP };
}
```

- [ ] **Step 1.4: 跑测试 PASS**

`pnpm test`
Expected: 117 PASS（M3 的 108 + 新 9）。

- [ ] **Step 1.5: Commit**

```bash
git add src/lib/calc-presets.ts tests/calc-presets.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(calc-presets): low_latency / balanced / high_throughput preset table (M4 task 1)"
```

---

## Task 2: calc-url.ts —— ExplorerState ↔ URLSearchParams

**Files:**
- Create: `src/lib/calc-url.ts`
- Create: `tests/calc-url.test.ts`

接口：

```ts
export function encodeExplorerState(s: ExplorerState): URLSearchParams;
export function decodeExplorerState(params: URLSearchParams, defaults: ExplorerState): ExplorerState;
```

URL 字段命名（短，便于分享）：
| field | param key |
|---|---|
| gpu_slug | `gpu` |
| num_cards | `n` |
| TP | `tp` |
| EP | `ep` |
| DP | `dp` |
| weight_quant | `wq` |
| kv_quant | `kvq` |
| mem_util | `util` |
| framework | `fw` |
| ctx | `ctx` |
| rounds | `r` |
| in_per | `ip` |
| out_per | `op` |
| prefix_hit | `ph` |
| concurrent | `c` |
| active_tab | `tab` |

未在 URL 出现的字段使用 defaults。空值不写入 URL。

- [ ] **Step 2.1: 写测试 `tests/calc-url.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { encodeExplorerState, decodeExplorerState } from '../src/lib/calc-url';
import type { ExplorerState } from '../src/lib/calc-presets';

const defaults: ExplorerState = {
  gpu_slug: 'h200-141gb', num_cards: 8,
  TP: 8, EP: 1, DP: 1,
  weight_quant: 'fp16', kv_quant: 'fp16',
  mem_util: 0.85, framework: 'vllm',
  ctx: 4096,
  rounds: 1, in_per: 200, out_per: 800, prefix_hit: 0, concurrent: 1,
  active_tab: 'kv',
};

describe('encodeExplorerState', () => {
  it('emits short keys for non-default values', () => {
    const s = { ...defaults, TP: 4, EP: 2, kv_quant: 'fp8' as const };
    const params = encodeExplorerState(s);
    expect(params.get('tp')).toBe('4');
    expect(params.get('ep')).toBe('2');
    expect(params.get('kvq')).toBe('fp8');
  });

  it('roundtrips via decode', () => {
    const s: ExplorerState = {
      ...defaults,
      gpu_slug: 'b200-180gb', num_cards: 4,
      TP: 4, EP: 1, DP: 1,
      kv_quant: 'fp8', mem_util: 0.9,
      ctx: 128000, rounds: 5, in_per: 100, out_per: 500,
      prefix_hit: 0.8, concurrent: 4,
      active_tab: 'agent',
    };
    const params = encodeExplorerState(s);
    const back = decodeExplorerState(params, defaults);
    expect(back).toEqual(s);
  });
});

describe('decodeExplorerState', () => {
  it('falls back to defaults for missing fields', () => {
    const params = new URLSearchParams('tp=4');
    const out = decodeExplorerState(params, defaults);
    expect(out.TP).toBe(4);
    expect(out.EP).toBe(defaults.EP);
    expect(out.gpu_slug).toBe(defaults.gpu_slug);
  });

  it('coerces numeric fields safely', () => {
    const params = new URLSearchParams('util=0.92&r=10&ph=0.5');
    const out = decodeExplorerState(params, defaults);
    expect(out.mem_util).toBe(0.92);
    expect(out.rounds).toBe(10);
    expect(out.prefix_hit).toBe(0.5);
  });

  it('rejects invalid enum values, falls back to default', () => {
    const params = new URLSearchParams('wq=bogus&tab=invalid&fw=fake');
    const out = decodeExplorerState(params, defaults);
    expect(out.weight_quant).toBe(defaults.weight_quant);
    expect(out.active_tab).toBe(defaults.active_tab);
    expect(out.framework).toBe(defaults.framework);
  });
});
```

- [ ] **Step 2.2: 跑测试，确认 FAIL**

`pnpm test tests/calc-url.test.ts`

- [ ] **Step 2.3: 实现 `src/lib/calc-url.ts`**

```ts
import type { ExplorerState } from './calc-presets';

const KEYS: Record<keyof ExplorerState, string> = {
  gpu_slug: 'gpu',
  num_cards: 'n',
  TP: 'tp',
  EP: 'ep',
  DP: 'dp',
  weight_quant: 'wq',
  kv_quant: 'kvq',
  mem_util: 'util',
  framework: 'fw',
  ctx: 'ctx',
  rounds: 'r',
  in_per: 'ip',
  out_per: 'op',
  prefix_hit: 'ph',
  concurrent: 'c',
  active_tab: 'tab',
};

const QUANT_VALUES = ['fp16', 'fp8', 'int4'] as const;
const FRAMEWORK_VALUES = ['vllm', 'sglang', 'trtllm'] as const;
const TAB_VALUES = ['kv', 'agent'] as const;

export function encodeExplorerState(s: ExplorerState): URLSearchParams {
  const p = new URLSearchParams();
  p.set(KEYS.gpu_slug, s.gpu_slug);
  p.set(KEYS.num_cards, String(s.num_cards));
  p.set(KEYS.TP, String(s.TP));
  p.set(KEYS.EP, String(s.EP));
  p.set(KEYS.DP, String(s.DP));
  p.set(KEYS.weight_quant, s.weight_quant);
  p.set(KEYS.kv_quant, s.kv_quant);
  p.set(KEYS.mem_util, String(s.mem_util));
  p.set(KEYS.framework, s.framework);
  p.set(KEYS.ctx, String(s.ctx));
  p.set(KEYS.rounds, String(s.rounds));
  p.set(KEYS.in_per, String(s.in_per));
  p.set(KEYS.out_per, String(s.out_per));
  p.set(KEYS.prefix_hit, String(s.prefix_hit));
  p.set(KEYS.concurrent, String(s.concurrent));
  p.set(KEYS.active_tab, s.active_tab);
  return p;
}

function num(p: URLSearchParams, key: string, fallback: number): number {
  const raw = p.get(key);
  if (raw == null) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function enumOr<T extends string>(p: URLSearchParams, key: string, allowed: readonly T[], fallback: T): T {
  const raw = p.get(key);
  if (raw == null) return fallback;
  return (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

export function decodeExplorerState(p: URLSearchParams, defaults: ExplorerState): ExplorerState {
  return {
    gpu_slug: p.get(KEYS.gpu_slug) ?? defaults.gpu_slug,
    num_cards: num(p, KEYS.num_cards, defaults.num_cards),
    TP: num(p, KEYS.TP, defaults.TP),
    EP: num(p, KEYS.EP, defaults.EP),
    DP: num(p, KEYS.DP, defaults.DP),
    weight_quant: enumOr(p, KEYS.weight_quant, QUANT_VALUES, defaults.weight_quant),
    kv_quant: enumOr(p, KEYS.kv_quant, QUANT_VALUES, defaults.kv_quant),
    mem_util: num(p, KEYS.mem_util, defaults.mem_util),
    framework: enumOr(p, KEYS.framework, FRAMEWORK_VALUES, defaults.framework),
    ctx: num(p, KEYS.ctx, defaults.ctx),
    rounds: num(p, KEYS.rounds, defaults.rounds),
    in_per: num(p, KEYS.in_per, defaults.in_per),
    out_per: num(p, KEYS.out_per, defaults.out_per),
    prefix_hit: num(p, KEYS.prefix_hit, defaults.prefix_hit),
    concurrent: num(p, KEYS.concurrent, defaults.concurrent),
    active_tab: enumOr(p, KEYS.active_tab, TAB_VALUES, defaults.active_tab),
  };
}
```

- [ ] **Step 2.4: 跑测试 PASS**

`pnpm test`
Expected: 121 PASS（117 + 4 新）。

- [ ] **Step 2.5: Commit**

```bash
git add src/lib/calc-url.ts tests/calc-url.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(calc-url): URL ↔ ExplorerState codec with short keys (M4 task 2)"
```

---

## Task 3: feedback-url.ts —— GitHub Issue prefill helper

**Files:**
- Create: `src/lib/feedback-url.ts`
- Create: `tests/feedback-url.test.ts`

接口：

```ts
export type FeedbackKind = 'data-correction' | 'recipe-stale' | 'formula-mismatch' | 'dead-link';

export interface FeedbackContext {
  kind: FeedbackKind;
  model_slug?: string;
  gpu_slug?: string;
  section: string;        // 例如 "kv-table fp16 row=128k"
  current_value?: string;
  current_url: string;
  notes?: string;
}

export interface FeedbackUrlOptions {
  repo: string;           // "llmdex/llmdex"
}

export function buildIssueUrl(ctx: FeedbackContext, opts?: FeedbackUrlOptions): string;
```

输出形如：`https://github.com/llmdex/llmdex/issues/new?labels=data-correction&title=...&body=...`

Body 是 Markdown，包含 context 字段。

- [ ] **Step 3.1: 写测试 `tests/feedback-url.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { buildIssueUrl, type FeedbackContext } from '../src/lib/feedback-url';

const baseCtx: FeedbackContext = {
  kind: 'data-correction',
  model_slug: 'deepseek-v3.2',
  section: 'kv-table fp16 row=128k',
  current_value: '3.2 GB',
  current_url: 'https://llmdex.example.com/zh/models/deepseek-v3.2/',
  notes: '',
};

describe('buildIssueUrl', () => {
  it('points to llmdex/llmdex issues/new by default', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    expect(url.host).toBe('github.com');
    expect(url.pathname).toBe('/llmdex/llmdex/issues/new');
  });

  it('uses custom repo when provided', () => {
    const url = new URL(buildIssueUrl(baseCtx, { repo: 'foo/bar' }));
    expect(url.pathname).toBe('/foo/bar/issues/new');
  });

  it('attaches the kind as a label', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    expect(url.searchParams.get('labels')).toBe('data-correction');
  });

  it('builds a descriptive title with model_slug + kind', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    const title = url.searchParams.get('title') ?? '';
    expect(title).toContain('deepseek-v3.2');
    expect(title).toContain('data-correction');
  });

  it('body contains all context fields', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    const body = url.searchParams.get('body') ?? '';
    expect(body).toContain('Section');
    expect(body).toContain('kv-table fp16 row=128k');
    expect(body).toContain('Current value');
    expect(body).toContain('3.2 GB');
    expect(body).toContain('Page');
    expect(body).toContain('https://llmdex.example.com/zh/models/deepseek-v3.2/');
  });

  it('omits empty optional fields from body', () => {
    const minimal: FeedbackContext = {
      kind: 'dead-link',
      section: 'recipe-table row 0 sglang_url',
      current_url: 'https://example.com/',
    };
    const url = new URL(buildIssueUrl(minimal));
    const body = url.searchParams.get('body') ?? '';
    expect(body).not.toContain('Current value');
    expect(body).not.toContain('Notes');
    expect(body).not.toContain('Model');
  });
});
```

- [ ] **Step 3.2: 跑测试，确认 FAIL**

`pnpm test tests/feedback-url.test.ts`

- [ ] **Step 3.3: 实现 `src/lib/feedback-url.ts`**

```ts
export type FeedbackKind = 'data-correction' | 'recipe-stale' | 'formula-mismatch' | 'dead-link';

export interface FeedbackContext {
  kind: FeedbackKind;
  model_slug?: string;
  gpu_slug?: string;
  section: string;
  current_value?: string;
  current_url: string;
  notes?: string;
}

export interface FeedbackUrlOptions {
  repo: string;
}

const DEFAULT_REPO = 'llmdex/llmdex';

function buildBody(ctx: FeedbackContext): string {
  const lines: string[] = [];
  lines.push(`**Section:** ${ctx.section}`);
  if (ctx.model_slug) lines.push(`**Model:** \`${ctx.model_slug}\``);
  if (ctx.gpu_slug) lines.push(`**GPU:** \`${ctx.gpu_slug}\``);
  if (ctx.current_value) lines.push(`**Current value:** ${ctx.current_value}`);
  lines.push(`**Page:** ${ctx.current_url}`);
  if (ctx.notes) lines.push('', '---', '', '**Notes:**', ctx.notes);
  return lines.join('\n');
}

function buildTitle(ctx: FeedbackContext): string {
  const subject = ctx.model_slug ?? ctx.gpu_slug ?? 'site';
  return `[${ctx.kind}] ${subject}: ${ctx.section}`;
}

export function buildIssueUrl(ctx: FeedbackContext, opts?: FeedbackUrlOptions): string {
  const repo = opts?.repo ?? DEFAULT_REPO;
  const url = new URL(`https://github.com/${repo}/issues/new`);
  url.searchParams.set('labels', ctx.kind);
  url.searchParams.set('title', buildTitle(ctx));
  url.searchParams.set('body', buildBody(ctx));
  return url.toString();
}
```

- [ ] **Step 3.4: 跑测试 PASS**

`pnpm test`
Expected: 127 PASS（121 + 6 新）。

- [ ] **Step 3.5: Commit**

```bash
git add src/lib/feedback-url.ts tests/feedback-url.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(feedback-url): GitHub Issue prefill URL builder (M4 task 3)"
```

---

## Task 4: 装 recharts 并扩 i18n 字典

**Files:**
- Modify: `package.json`
- Modify: `src/i18n/zh.json`
- Modify: `src/i18n/en.json`

- [ ] **Step 4.1: 安装 recharts**

```bash
pnpm add recharts@^2.13
```

- [ ] **Step 4.2: 修改 `src/i18n/zh.json`**

读现有 `src/i18n/zh.json`，在最后一个 key 前追加：

```json
  "explorer_tab_kv": "KV / 显存",
  "explorer_tab_agent": "Agent 模拟",
  "explorer_gpu": "GPU",
  "explorer_num_cards": "卡数",
  "explorer_tp": "TP",
  "explorer_ep": "EP",
  "explorer_dp": "DP",
  "explorer_weight_quant": "权重量化",
  "explorer_kv_quant": "KV 量化",
  "explorer_mem_util": "mem_util",
  "explorer_framework": "推理框架",
  "explorer_constraints_ok": "✓ 约束满足",
  "explorer_constraints_violations": "✗ {n} 项约束不满足",
  "explorer_budget_total": "总显存",
  "explorer_budget_after_util": "× mem_util",
  "explorer_budget_weight": "− 权重/卡",
  "explorer_budget_runtime": "− 运行时/卡",
  "explorer_budget_activation": "− 激活/卡",
  "explorer_budget_kv": "= KV 预算/卡",
  "explorer_cluster_kv": "集群 KV 容量",
  "explorer_capacity_label_single_long": "单 session 最长 context",
  "explorer_capacity_label_medium": "32 sessions @ 等量 context",
  "explorer_capacity_label_short_many": "1024 sessions @ 等量 context",
  "explorer_capacity_value": "{n} tok",
  "explorer_oom": "✗ 显存不足",
  "explorer_preset_low_latency": "Low Latency",
  "explorer_preset_balanced": "Balanced",
  "explorer_preset_high_throughput": "High Throughput",
  "agent_rounds": "轮数",
  "agent_in_per": "每轮 input",
  "agent_out_per": "每轮 output",
  "agent_prefix_hit": "Prefix cache 命中率",
  "agent_concurrent": "并发 sessions",
  "agent_chart_round": "第 N 轮",
  "agent_chart_session_kv": "单 session KV",
  "agent_chart_total_kv": "总 KV",
  "agent_final_kv": "最终 KV / 卡",
  "agent_oom_compare_prefix_off": "若 prefix cache 关闭 → {value}",
  "agent_oom_compare_concurrent_one": "若并发降到 1 → {value}",
  "compare_pick_models": "选择对比的模型（最多 4 个）",
  "compare_clear": "清空选择",
  "compare_row_per_token_kv": "Per-token KV (FP16)",
  "compare_row_kv_at_128k": "KV @128K (FP16)",
  "compare_row_weight_fp16": "权重 (FP16)",
  "compare_row_min_cards_h200": "最低 H200 部署卡数",
  "compare_row_recipes": "官方配方",
  "feedback_open_button": "🚩 反馈",
  "feedback_modal_title": "反馈这个数字 / 链接",
  "feedback_kind_label": "问题类型",
  "feedback_kind_data_correction": "数字错误",
  "feedback_kind_recipe_stale": "配方过期",
  "feedback_kind_formula_mismatch": "公式不适用",
  "feedback_kind_dead_link": "链接 404",
  "feedback_notes_label": "备注（可选）",
  "feedback_submit": "去 GitHub 提交",
  "feedback_cancel": "取消"
```

记得：将这些 key 插入到 zh.json 已有的最后一个 key（`"supported_models_none": "..."`）后面，逗号 + 换行后追加；最末一个 key（`"feedback_cancel"`）不带逗号。

- [ ] **Step 4.3: 修改 `src/i18n/en.json`**

镜像追加（同样在最后一个 key 后），所有 value 改为英文：

```json
  "explorer_tab_kv": "KV / Memory",
  "explorer_tab_agent": "Agent simulation",
  "explorer_gpu": "GPU",
  "explorer_num_cards": "Cards",
  "explorer_tp": "TP",
  "explorer_ep": "EP",
  "explorer_dp": "DP",
  "explorer_weight_quant": "Weight quant",
  "explorer_kv_quant": "KV quant",
  "explorer_mem_util": "mem_util",
  "explorer_framework": "Framework",
  "explorer_constraints_ok": "✓ Constraints OK",
  "explorer_constraints_violations": "✗ {n} constraint violation(s)",
  "explorer_budget_total": "Total memory",
  "explorer_budget_after_util": "× mem_util",
  "explorer_budget_weight": "− weight/card",
  "explorer_budget_runtime": "− runtime/card",
  "explorer_budget_activation": "− activation/card",
  "explorer_budget_kv": "= KV budget/card",
  "explorer_cluster_kv": "Cluster KV total",
  "explorer_capacity_label_single_long": "Single session, max context",
  "explorer_capacity_label_medium": "32 sessions @ equal context",
  "explorer_capacity_label_short_many": "1024 sessions @ equal context",
  "explorer_capacity_value": "{n} tok",
  "explorer_oom": "✗ Out of memory",
  "explorer_preset_low_latency": "Low Latency",
  "explorer_preset_balanced": "Balanced",
  "explorer_preset_high_throughput": "High Throughput",
  "agent_rounds": "Rounds",
  "agent_in_per": "Input / round",
  "agent_out_per": "Output / round",
  "agent_prefix_hit": "Prefix cache hit rate",
  "agent_concurrent": "Concurrent sessions",
  "agent_chart_round": "Round N",
  "agent_chart_session_kv": "Session KV",
  "agent_chart_total_kv": "Total KV",
  "agent_final_kv": "Final KV / card",
  "agent_oom_compare_prefix_off": "If prefix cache off → {value}",
  "agent_oom_compare_concurrent_one": "If concurrent=1 → {value}",
  "compare_pick_models": "Pick models to compare (up to 4)",
  "compare_clear": "Clear selection",
  "compare_row_per_token_kv": "Per-token KV (FP16)",
  "compare_row_kv_at_128k": "KV @128K (FP16)",
  "compare_row_weight_fp16": "Weight (FP16)",
  "compare_row_min_cards_h200": "Min H200 cards",
  "compare_row_recipes": "Official recipes",
  "feedback_open_button": "🚩 Report",
  "feedback_modal_title": "Report this number / link",
  "feedback_kind_label": "Issue type",
  "feedback_kind_data_correction": "Number is wrong",
  "feedback_kind_recipe_stale": "Recipe is stale",
  "feedback_kind_formula_mismatch": "Formula doesn't apply",
  "feedback_kind_dead_link": "Link is 404",
  "feedback_notes_label": "Notes (optional)",
  "feedback_submit": "Open on GitHub",
  "feedback_cancel": "Cancel"
```

- [ ] **Step 4.4: 验证 typecheck + tests**

```bash
pnpm typecheck
pnpm test
```
Expected: 都过；现有 t() 测试不依赖新 key 所以不会回归。

- [ ] **Step 4.5: Commit**

```bash
git add package.json pnpm-lock.yaml src/i18n/zh.json src/i18n/en.json
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "chore: add recharts + extend i18n dicts for M4 strings (M4 task 4)"
```

---

## Task 5: DeploymentExplorer 主 island 骨架（tab 切换 + props）

**Files:**
- Create: `src/islands/DeploymentExplorer/index.tsx`
- Create: `src/islands/DeploymentExplorer/SharedControls.tsx`

骨架阶段先做：tab 切换 + GPU/卡数/TP/EP/DP/quant/mem_util/framework 控件，但不接任何计算。Tab body 是空 div。preset chips 也是 Task 7 才接。

接收 props：

```ts
interface DeploymentExplorerProps {
  model: Model;        // 单个模型
  gpus: GPU[];         // 全部 GPU 供选择
  i18n: Record<string, string>;  // 预提取的字符串字典
  initialUrl: string;  // SSR 时空字符串，CSR 时 window.location.href
}
```

- [ ] **Step 5.1: 写 `src/islands/DeploymentExplorer/SharedControls.tsx`**

```tsx
import * as React from 'react';
import type { GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';

interface Props {
  state: ExplorerState;
  gpus: GPU[];
  i18n: Record<string, string>;
  onChange: (patch: Partial<ExplorerState>) => void;
}

export function SharedControls({ state, gpus, i18n, onChange }: Props): React.ReactElement {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_gpu}</span>
        <select
          value={state.gpu_slug}
          onChange={(e) => onChange({ gpu_slug: e.target.value })}
          className="card px-2 py-1"
        >
          {gpus.map((g) => (
            <option key={g.slug} value={g.slug}>{g.display_name}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_num_cards}</span>
        <input
          type="number" min={1} value={state.num_cards}
          onChange={(e) => onChange({ num_cards: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_tp}</span>
        <input type="number" min={1} value={state.TP}
          onChange={(e) => onChange({ TP: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_ep}</span>
        <input type="number" min={1} value={state.EP}
          onChange={(e) => onChange({ EP: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_dp}</span>
        <input type="number" min={1} value={state.DP}
          onChange={(e) => onChange({ DP: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_weight_quant}</span>
        <select value={state.weight_quant} onChange={(e) => onChange({ weight_quant: e.target.value as ExplorerState['weight_quant'] })} className="card px-2 py-1">
          <option value="fp16">FP16</option>
          <option value="fp8">FP8</option>
          <option value="int4">INT4</option>
        </select>
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_kv_quant}</span>
        <select value={state.kv_quant} onChange={(e) => onChange({ kv_quant: e.target.value as ExplorerState['kv_quant'] })} className="card px-2 py-1">
          <option value="fp16">FP16</option>
          <option value="fp8">FP8</option>
          <option value="int4">INT4</option>
        </select>
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_framework}</span>
        <select value={state.framework} onChange={(e) => onChange({ framework: e.target.value as ExplorerState['framework'] })} className="card px-2 py-1">
          <option value="vllm">vLLM</option>
          <option value="sglang">SGLang</option>
          <option value="trtllm">TRT-LLM</option>
        </select>
      </label>
      <label className="flex flex-col col-span-2">
        <span className="muted text-xs">{i18n.explorer_mem_util}: {state.mem_util.toFixed(2)}</span>
        <input type="range" min={0.5} max={0.98} step={0.01} value={state.mem_util}
          onChange={(e) => onChange({ mem_util: Number(e.target.value) })}
        />
      </label>
    </div>
  );
}
```

- [ ] **Step 5.2: 写 `src/islands/DeploymentExplorer/index.tsx`（骨架）**

```tsx
import * as React from 'react';
import { useState } from 'react';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import { SharedControls } from './SharedControls';

interface Props {
  model: Model;
  gpus: GPU[];
  i18n: Record<string, string>;
  defaultGpuSlug: string;
  defaultNumCards: number;
}

function buildInitialState(p: Props): ExplorerState {
  return {
    gpu_slug: p.defaultGpuSlug,
    num_cards: p.defaultNumCards,
    TP: 1, EP: 1, DP: 1,
    weight_quant: 'fp16',
    kv_quant: 'fp16',
    mem_util: 0.85,
    framework: 'vllm',
    ctx: 4096,
    rounds: 1, in_per: 200, out_per: 800, prefix_hit: 0, concurrent: 1,
    active_tab: 'kv',
  };
}

export default function DeploymentExplorer(props: Props): React.ReactElement {
  const { i18n } = props;
  const [state, setState] = useState<ExplorerState>(() => buildInitialState(props));

  const update = (patch: Partial<ExplorerState>): void => setState((prev) => ({ ...prev, ...patch }));

  return (
    <section className="card p-4 my-6">
      <div className="flex gap-2 mb-3 border-b" style={{ borderColor: 'var(--color-border)' }}>
        <button
          type="button"
          className={'px-3 py-1 text-sm ' + (state.active_tab === 'kv' ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]' : 'muted')}
          onClick={() => update({ active_tab: 'kv' })}
        >
          {i18n.explorer_tab_kv}
        </button>
        <button
          type="button"
          className={'px-3 py-1 text-sm ' + (state.active_tab === 'agent' ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]' : 'muted')}
          onClick={() => update({ active_tab: 'agent' })}
        >
          {i18n.explorer_tab_agent}
        </button>
      </div>

      <SharedControls state={state} gpus={props.gpus} i18n={i18n} onChange={update} />

      <div className="mt-4">
        {state.active_tab === 'kv' && <div data-tab="kv">[KV calc body — Task 6]</div>}
        {state.active_tab === 'agent' && <div data-tab="agent">[Agent sim body — Task 9]</div>}
      </div>
    </section>
  );
}
```

- [ ] **Step 5.3: typecheck**

`pnpm typecheck`
Expected: clean.

- [ ] **Step 5.4: Commit**

```bash
git add src/islands/DeploymentExplorer/index.tsx src/islands/DeploymentExplorer/SharedControls.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(explorer): DeploymentExplorer skeleton with tab switcher + shared controls (M4 task 5)"
```

---

## Task 6: KV-Calc tab 实体（约束校验 + 预算分项 + capacity）

**Files:**
- Create: `src/islands/DeploymentExplorer/KvCalcTab.tsx`
- Modify: `src/islands/DeploymentExplorer/index.tsx`（接入 KvCalcTab）

KvCalcTab 计算：
- 用 `validateParallelism(model, plan)` 列约束违反
- 用 `computeBudget({ model, gpu, plan, weightQuant, framework, memUtil })` 算预算分项
- 用 `kvPerTokenPerLayer(model, kv_quant)` × num_layers → per-token KV
- 用 `translateCapacity(budget, perTokenKv * num_layers? wait per-token is already × num_layers in context-tiers)` —— 直接用 per-token (across all layers) 给 translateCapacity

检查：`buildKvTable(model)[0].fp16_bytes` 已是"per-token across all layers"，对应 quant 取对应列。或者 in client，用：

```ts
const perLayer = kvPerTokenPerLayer(model, state.kv_quant).bytes_per_token_per_layer;
const perTokenAllLayers = perLayer * model.architecture.num_layers;
```

- [ ] **Step 6.1: 写 `src/islands/DeploymentExplorer/KvCalcTab.tsx`**

```tsx
import * as React from 'react';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import { kvPerTokenPerLayer } from '../../lib/kv-formulas';
import { validateParallelism } from '../../lib/parallelism';
import { computeBudget, translateCapacity } from '../../lib/gpu-budget';
import { formatBytes } from '../../lib/format';

interface Props {
  model: Model;
  gpu: GPU;
  state: ExplorerState;
  i18n: Record<string, string>;
}

function fmtTok(n: number, template: string): string {
  if (n <= 0) return template.replace('{n}', '0');
  return template.replace('{n}', n.toLocaleString());
}

export function KvCalcTab({ model, gpu, state, i18n }: Props): React.ReactElement {
  const issues = validateParallelism(model, {
    num_cards: state.num_cards, TP: state.TP, EP: state.EP, DP: state.DP,
  });

  const perLayer = kvPerTokenPerLayer(model, state.kv_quant).bytes_per_token_per_layer;
  const perTokenAllLayers = perLayer * model.architecture.num_layers;

  let budget = null as ReturnType<typeof computeBudget> | null;
  let capacity = null as ReturnType<typeof translateCapacity> | null;
  let runtimeError: string | null = null;
  try {
    budget = computeBudget({
      model, gpu,
      plan: { num_cards: state.num_cards, TP: state.TP, EP: state.EP, DP: state.DP },
      weightQuant: state.weight_quant,
      framework: state.framework,
      memUtil: state.mem_util,
    });
    capacity = translateCapacity(budget, perTokenAllLayers);
  } catch (err) {
    runtimeError = err instanceof Error ? err.message : String(err);
  }

  return (
    <div className="space-y-4">
      <div className="text-sm">
        {issues.length === 0 ? (
          <span className="text-[var(--color-accent)]">{i18n.explorer_constraints_ok}</span>
        ) : (
          <details className="callout">
            <summary>{i18n.explorer_constraints_violations.replace('{n}', String(issues.length))}</summary>
            <ul className="list-disc list-inside mt-2">
              {issues.map((i, idx) => <li key={idx} className="text-xs">{i.message}</li>)}
            </ul>
          </details>
        )}
      </div>

      {runtimeError && <div className="callout text-xs">{runtimeError}</div>}

      {budget && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card p-3">
            <h4 className="text-sm font-semibold mb-2">Per-card</h4>
            <table className="w-full text-xs font-mono">
              <tbody>
                <tr><td className="muted">{i18n.explorer_budget_total}</td><td className="text-right">{formatBytes(budget.per_card_total_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_after_util}</td><td className="text-right">{formatBytes(budget.per_card_after_util_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_weight}</td><td className="text-right">{formatBytes(budget.per_card_weight_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_runtime}</td><td className="text-right">{formatBytes(budget.per_card_runtime_overhead_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_activation}</td><td className="text-right">{formatBytes(budget.per_card_activation_overhead_bytes)}</td></tr>
                <tr className="font-semibold border-t" style={{ borderColor: 'var(--color-border)' }}>
                  <td>{i18n.explorer_budget_kv}</td>
                  <td className="text-right">{budget.fits ? formatBytes(budget.per_card_kv_budget_bytes) : i18n.explorer_oom}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card p-3">
            <h4 className="text-sm font-semibold mb-2">{i18n.explorer_cluster_kv}</h4>
            <p className="text-2xl font-mono mb-3">{formatBytes(budget.cluster_kv_total_bytes)}</p>
            {capacity && (
              <ul className="text-xs space-y-1">
                {capacity.map((c) => (
                  <li key={c.label}>
                    <span className="muted">{i18n[`explorer_capacity_label_${c.label}`]}: </span>
                    <span className="font-mono">{fmtTok(c.context_per_session, i18n.explorer_capacity_value)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 6.2: 修改 `src/islands/DeploymentExplorer/index.tsx`**

替换 KV tab 占位为真实 KvCalcTab：

```tsx
// 在文件顶部 imports 区追加：
import { KvCalcTab } from './KvCalcTab';

// 找到 `[KV calc body — Task 6]` 那一行，整体替换为：
{state.active_tab === 'kv' && (() => {
  const gpu = props.gpus.find((g) => g.slug === state.gpu_slug);
  return gpu ? <KvCalcTab model={props.model} gpu={gpu} state={state} i18n={i18n} /> : <div className="callout text-xs">unknown GPU</div>;
})()}
```

- [ ] **Step 6.3: typecheck**

`pnpm typecheck`
Expected: clean。

- [ ] **Step 6.4: Commit**

```bash
git add src/islands/DeploymentExplorer/KvCalcTab.tsx src/islands/DeploymentExplorer/index.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(explorer): KV calc tab with constraints + budget + capacity (M4 task 6)"
```

---

## Task 7: Preset chips + URL ↔ state sync

**Files:**
- Create: `src/islands/DeploymentExplorer/PresetChips.tsx`
- Modify: `src/islands/DeploymentExplorer/index.tsx`

- [ ] **Step 7.1: 写 `src/islands/DeploymentExplorer/PresetChips.tsx`**

```tsx
import * as React from 'react';
import type { Model } from '../../lib/schema';
import { PRESET_NAMES, applyPreset, type ExplorerState, type PresetName } from '../../lib/calc-presets';

interface Props {
  model: Model;
  gpu_typical_cluster_unit: number;
  i18n: Record<string, string>;
  state: ExplorerState;
  onApply: (next: ExplorerState) => void;
}

export function PresetChips({ model, gpu_typical_cluster_unit, i18n, state, onApply }: Props): React.ReactElement {
  const presetInput = {
    num_attention_heads: model.architecture.num_attention_heads,
    num_kv_heads: model.architecture.num_kv_heads,
    is_moe: model.architecture.type === 'moe',
    num_experts: model.architecture.moe?.num_experts ?? 0,
    typical_cluster_unit: gpu_typical_cluster_unit,
  };

  const apply = (name: PresetName): void => onApply(applyPreset(name, presetInput, state));

  return (
    <div className="flex gap-2 mb-3 text-xs">
      {PRESET_NAMES.map((name) => (
        <button
          key={name}
          type="button"
          onClick={() => apply(name)}
          className="px-2 py-1 rounded border border-[var(--color-border)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
        >
          {i18n[`explorer_preset_${name}`]}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 7.2: 修改 `src/islands/DeploymentExplorer/index.tsx`**

完整替换为以下内容（加 PresetChips 调用 + URL 同步 useEffect）：

```tsx
import * as React from 'react';
import { useEffect, useState } from 'react';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import { decodeExplorerState, encodeExplorerState } from '../../lib/calc-url';
import { SharedControls } from './SharedControls';
import { PresetChips } from './PresetChips';
import { KvCalcTab } from './KvCalcTab';

interface Props {
  model: Model;
  gpus: GPU[];
  i18n: Record<string, string>;
  defaultGpuSlug: string;
  defaultNumCards: number;
}

function buildDefaults(p: Props): ExplorerState {
  return {
    gpu_slug: p.defaultGpuSlug,
    num_cards: p.defaultNumCards,
    TP: 1, EP: 1, DP: 1,
    weight_quant: 'fp16',
    kv_quant: 'fp16',
    mem_util: 0.85,
    framework: 'vllm',
    ctx: 4096,
    rounds: 1, in_per: 200, out_per: 800, prefix_hit: 0, concurrent: 1,
    active_tab: 'kv',
  };
}

export default function DeploymentExplorer(props: Props): React.ReactElement {
  const { i18n } = props;
  const defaults = buildDefaults(props);
  const [state, setState] = useState<ExplorerState>(defaults);

  // On mount: read URL into state
  useEffect(() => {
    const url = new URL(window.location.href);
    const decoded = decodeExplorerState(url.searchParams, defaults);
    setState(decoded);
    // intentionally only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Whenever state changes, write to URL (replaceState, no reload)
  useEffect(() => {
    const url = new URL(window.location.href);
    const params = encodeExplorerState(state);
    history.replaceState(null, '', `${url.pathname}?${params.toString()}`);
  }, [state]);

  const update = (patch: Partial<ExplorerState>): void => setState((prev) => ({ ...prev, ...patch }));
  const replace = (next: ExplorerState): void => setState(next);

  const gpu = props.gpus.find((g) => g.slug === state.gpu_slug);

  return (
    <section className="card p-4 my-6">
      <div className="flex gap-2 mb-3 border-b" style={{ borderColor: 'var(--color-border)' }}>
        <button
          type="button"
          className={'px-3 py-1 text-sm ' + (state.active_tab === 'kv' ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]' : 'muted')}
          onClick={() => update({ active_tab: 'kv' })}
        >
          {i18n.explorer_tab_kv}
        </button>
        <button
          type="button"
          className={'px-3 py-1 text-sm ' + (state.active_tab === 'agent' ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]' : 'muted')}
          onClick={() => update({ active_tab: 'agent' })}
        >
          {i18n.explorer_tab_agent}
        </button>
      </div>

      {gpu && (
        <PresetChips
          model={props.model}
          gpu_typical_cluster_unit={gpu.typical_cluster_unit}
          i18n={i18n}
          state={state}
          onApply={replace}
        />
      )}

      <SharedControls state={state} gpus={props.gpus} i18n={i18n} onChange={update} />

      <div className="mt-4">
        {state.active_tab === 'kv' && gpu && <KvCalcTab model={props.model} gpu={gpu} state={state} i18n={i18n} />}
        {state.active_tab === 'agent' && <div data-tab="agent">[Agent sim body — Task 9]</div>}
        {!gpu && <div className="callout text-xs">unknown GPU: {state.gpu_slug}</div>}
      </div>
    </section>
  );
}
```

- [ ] **Step 7.3: typecheck**

`pnpm typecheck`
Expected: clean。

- [ ] **Step 7.4: Commit**

```bash
git add src/islands/DeploymentExplorer/PresetChips.tsx src/islands/DeploymentExplorer/index.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(explorer): preset chips + URL state sync (M4 task 7)"
```

---

## Task 8: 接 DeploymentExplorer 到模型详情页

**Files:**
- Modify: `src/pages/[lang]/models/[slug].astro`

替换 M3 留下的两个占位 section（calculator + agent placeholder）为单个 DeploymentExplorer。

- [ ] **Step 8.1: 修改 `src/pages/[lang]/models/[slug].astro`**

完整替换为：

```astro
---
import SiteShell from '../../../components/SiteShell.astro';
import KVTable from '../../../components/KVTable.astro';
import SpecsTable from '../../../components/SpecsTable.astro';
import RecipeTable from '../../../components/RecipeTable.astro';
import RaschkaCallout from '../../../components/RaschkaCallout.astro';
import DeploymentExplorer from '../../../islands/DeploymentExplorer/index.tsx';
import { loadAllModels, loadAllGpus } from '../../../lib/site-data';
import { LOCALES, type Locale, t, type StringKey } from '../../../lib/i18n';

export function getStaticPaths() {
  const entries = loadAllModels();
  const out: Array<{ params: { lang: string; slug: string }; props: { entry: typeof entries[number] } }> = [];
  for (const lang of LOCALES) {
    for (const entry of entries) {
      out.push({ params: { lang, slug: entry.model.slug }, props: { entry } });
    }
  }
  return out;
}

const { entry } = Astro.props;
const lang = Astro.params.lang as Locale;
const tagline = entry.model.i18n[lang].tagline;
const gpus = loadAllGpus();

const explorerKeys: StringKey[] = [
  'explorer_tab_kv','explorer_tab_agent','explorer_gpu','explorer_num_cards','explorer_tp','explorer_ep','explorer_dp',
  'explorer_weight_quant','explorer_kv_quant','explorer_mem_util','explorer_framework',
  'explorer_constraints_ok','explorer_constraints_violations',
  'explorer_budget_total','explorer_budget_after_util','explorer_budget_weight','explorer_budget_runtime','explorer_budget_activation','explorer_budget_kv',
  'explorer_cluster_kv','explorer_capacity_label_single_long','explorer_capacity_label_medium','explorer_capacity_label_short_many','explorer_capacity_value','explorer_oom',
  'explorer_preset_low_latency','explorer_preset_balanced','explorer_preset_high_throughput',
  'agent_rounds','agent_in_per','agent_out_per','agent_prefix_hit','agent_concurrent',
  'agent_chart_round','agent_chart_session_kv','agent_chart_total_kv','agent_final_kv',
  'agent_oom_compare_prefix_off','agent_oom_compare_concurrent_one',
];
const explorerI18n: Record<string, string> = {};
for (const k of explorerKeys) explorerI18n[k] = t(lang, k);

const defaultGpu = gpus[0]!;
---

<SiteShell locale={lang} pathWithoutLocale={`/models/${entry.model.slug}/`} title={entry.model.display_name}>
  <a href={`/${lang}/`} class="text-sm muted">{t(lang, 'back_home')}</a>

  <header class="mb-4 mt-2">
    <h1 class="text-3xl font-bold">{entry.model.display_name}</h1>
    <p class="muted text-sm mt-1">
      <span class="uppercase">{entry.model.family}</span>
      {' · '}
      {entry.model.release_date}
      {' · '}
      <a href={entry.model.homepage} target="_blank" rel="noopener">{entry.model.hf_repo} ↗</a>
    </p>
    <p class="mt-2">{tagline}</p>
  </header>

  <RaschkaCallout model={entry.model} locale={lang} />
  <SpecsTable model={entry.model} locale={lang} />
  <KVTable entry={entry} locale={lang} />
  <RecipeTable model={entry.model} locale={lang} />

  <DeploymentExplorer
    client:load
    model={entry.model}
    gpus={gpus}
    i18n={explorerI18n}
    defaultGpuSlug={defaultGpu.slug}
    defaultNumCards={defaultGpu.typical_cluster_unit}
  />
</SiteShell>
```

注意：删除了之前 M3 的两个 placeholder section。DeploymentExplorer 内部已含 tab 切换（KV/Agent），不需要外部分块。

- [ ] **Step 8.2: 跑 build smoke**

```bash
pnpm derived
pnpm build
```
Expected: build 成功，生成 14 页 HTML 不变。

- [ ] **Step 8.3: 手动起 dev server 验证（可选）**

```bash
pnpm dev &
sleep 4
curl -s http://localhost:4321/zh/models/deepseek-v3.2/ | grep -E "DeploymentExplorer|client" | head -5
kill %1
```
Expected: HTML 中可见 `astro-island` 标签或 `client="load"` 属性。失败不阻塞。

- [ ] **Step 8.4: Commit**

```bash
git add 'src/pages/[lang]/models/[slug].astro'
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(detail): wire DeploymentExplorer into model detail page (M4 task 8)"
```

---

## Task 9: AgentSimTab —— 4 旋钮 + simulateAgent 计算

**Files:**
- Create: `src/islands/DeploymentExplorer/AgentSimTab.tsx`
- Modify: `src/islands/DeploymentExplorer/index.tsx`（接 AgentSimTab）

- [ ] **Step 9.1: 写 `src/islands/DeploymentExplorer/AgentSimTab.tsx`**（先不含图表，Task 10 加）

```tsx
import * as React from 'react';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import { kvPerTokenPerLayer } from '../../lib/kv-formulas';
import { simulateAgent } from '../../lib/agent-sim';
import { computeBudget } from '../../lib/gpu-budget';
import { formatBytes } from '../../lib/format';

interface Props {
  model: Model;
  gpu: GPU;
  state: ExplorerState;
  i18n: Record<string, string>;
  onChange: (patch: Partial<ExplorerState>) => void;
}

export function AgentSimTab({ model, gpu, state, i18n, onChange }: Props): React.ReactElement {
  const perLayer = kvPerTokenPerLayer(model, state.kv_quant).bytes_per_token_per_layer;
  const perTokenAllLayers = perLayer * model.architecture.num_layers;

  const result = simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: state.prefix_hit,
    concurrentSessions: state.concurrent,
  });

  let perCardKvBudget = 0;
  let fits = false;
  try {
    const budget = computeBudget({
      model, gpu,
      plan: { num_cards: state.num_cards, TP: state.TP, EP: state.EP, DP: state.DP },
      weightQuant: state.weight_quant,
      framework: state.framework,
      memUtil: state.mem_util,
    });
    perCardKvBudget = budget.per_card_kv_budget_bytes;
    fits = result.final_total_kv_bytes <= budget.cluster_kv_total_bytes;
  } catch {
    /* swallow constraint errors; KV calc tab shows them */
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_rounds}: {state.rounds}</span>
          <input type="range" min={1} max={50} step={1} value={state.rounds}
            onChange={(e) => onChange({ rounds: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_in_per}: {state.in_per}</span>
          <input type="range" min={10} max={5000} step={10} value={state.in_per}
            onChange={(e) => onChange({ in_per: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_out_per}: {state.out_per}</span>
          <input type="range" min={10} max={5000} step={10} value={state.out_per}
            onChange={(e) => onChange({ out_per: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_prefix_hit}: {(state.prefix_hit * 100).toFixed(0)}%</span>
          <input type="range" min={0} max={1} step={0.01} value={state.prefix_hit}
            onChange={(e) => onChange({ prefix_hit: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_concurrent}: {state.concurrent}</span>
          <input type="range" min={1} max={1024} step={1} value={state.concurrent}
            onChange={(e) => onChange({ concurrent: Number(e.target.value) })}
          />
        </label>
      </div>

      <div className="card p-3">
        <h4 className="text-sm font-semibold mb-2">{i18n.agent_final_kv}</h4>
        <p className="text-2xl font-mono">
          {formatBytes(result.final_total_kv_bytes)}
          {' '}
          {fits ? (
            <span className="text-xs text-[var(--color-accent)]">{i18n.explorer_constraints_ok}</span>
          ) : (
            <span className="text-xs">{i18n.explorer_oom}</span>
          )}
        </p>
        <p className="text-xs muted mt-1">per-card budget: {formatBytes(perCardKvBudget)}</p>
      </div>

      <div data-chart="agent-series" className="card p-3 text-xs muted">
        Chart in Task 10. Series length: {result.series.length}
      </div>

      <div data-callout="agent-compare" className="text-xs muted">
        OOM compare callouts in Task 11.
      </div>
    </div>
  );
}
```

- [ ] **Step 9.2: 修改 `src/islands/DeploymentExplorer/index.tsx`**

把 `[Agent sim body — Task 9]` 占位替换为：

```tsx
{state.active_tab === 'agent' && gpu && (
  <AgentSimTab model={props.model} gpu={gpu} state={state} i18n={i18n} onChange={update} />
)}
```

并在 imports 顶部加：

```tsx
import { AgentSimTab } from './AgentSimTab';
```

- [ ] **Step 9.3: typecheck + build smoke**

```bash
pnpm typecheck
pnpm build
```
Expected: 都过。

- [ ] **Step 9.4: Commit**

```bash
git add src/islands/DeploymentExplorer/AgentSimTab.tsx src/islands/DeploymentExplorer/index.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(explorer): Agent sim tab with 4 sliders + final KV summary (M4 task 9)"
```

---

## Task 10: AgentSimTab —— Recharts 增长曲线

**Files:**
- Modify: `src/islands/DeploymentExplorer/AgentSimTab.tsx`

把 Step 9.1 中的 `<div data-chart="agent-series">...</div>` 替换为真实 Recharts 折线图。

- [ ] **Step 10.1: 修改 AgentSimTab.tsx**

在文件顶 imports 加：

```tsx
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
```

替换 chart 占位 div 为：

```tsx
<div className="card p-3">
  <h4 className="text-sm font-semibold mb-2">{i18n.agent_chart_round}</h4>
  <div style={{ width: '100%', height: 220 }}>
    <ResponsiveContainer>
      <LineChart data={result.series} margin={{ top: 8, right: 16, bottom: 8, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
        <XAxis dataKey="round" stroke="var(--color-fg-muted)" tick={{ fontSize: 10 }} />
        <YAxis tickFormatter={(v: number) => formatBytes(v).replace(' ', '')} stroke="var(--color-fg-muted)" tick={{ fontSize: 10 }} />
        <Tooltip
          formatter={(v: number, name: string) => [formatBytes(v), name === 'session_kv_bytes' ? i18n.agent_chart_session_kv : i18n.agent_chart_total_kv]}
          labelFormatter={(label: number) => `${i18n.agent_chart_round}: ${label}`}
          contentStyle={{ background: 'var(--color-card-bg)', border: '1px solid var(--color-border)', fontSize: 12 }}
        />
        <Line type="monotone" dataKey="session_kv_bytes" stroke="var(--color-accent)" dot={false} />
        <Line type="monotone" dataKey="total_kv_bytes" stroke="var(--color-warn)" dot={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>
</div>
```

- [ ] **Step 10.2: typecheck + build smoke**

```bash
pnpm typecheck
pnpm build
```
Expected: 通过。Recharts 因 SSR 限制，必须仅在 client（已是 island，OK）。

- [ ] **Step 10.3: Commit**

```bash
git add src/islands/DeploymentExplorer/AgentSimTab.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(explorer): Recharts KV growth curve in Agent tab (M4 task 10)"
```

---

## Task 11: AgentSimTab —— OOM compare callouts

**Files:**
- Modify: `src/islands/DeploymentExplorer/AgentSimTab.tsx`

把 Step 9.1 中的 `<div data-callout="agent-compare">...</div>` 替换为两个对比 callout：
- "若 prefix_cache=0" 时的 final KV
- "若 concurrent=1" 时的 final KV

- [ ] **Step 11.1: 修改 AgentSimTab.tsx**

替换 callout 占位 div 为：

```tsx
{(() => {
  const noPrefix = simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: 0,
    concurrentSessions: state.concurrent,
  });
  const oneConcurrent = simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: state.prefix_hit,
    concurrentSessions: 1,
  });
  return (
    <ul className="text-xs muted space-y-1">
      <li>{i18n.agent_oom_compare_prefix_off.replace('{value}', formatBytes(noPrefix.final_total_kv_bytes))}</li>
      <li>{i18n.agent_oom_compare_concurrent_one.replace('{value}', formatBytes(oneConcurrent.final_total_kv_bytes))}</li>
    </ul>
  );
})()}
```

- [ ] **Step 11.2: typecheck + build**

```bash
pnpm typecheck && pnpm build
```

- [ ] **Step 11.3: Commit**

```bash
git add src/islands/DeploymentExplorer/AgentSimTab.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(explorer): Agent OOM compare callouts (prefix=0, concurrent=1) (M4 task 11)"
```

---

## Task 12: ComparePanel island + 接 /compare 页

**Files:**
- Create: `src/islands/ComparePanel.tsx`
- Modify: `src/pages/[lang]/compare.astro`

ComparePanel 行为：
- 从 URL `?models=slug1,slug2,slug3` 读初始选择
- 顶部多选下拉 / 复选框列表，最多 4 个
- 渲染对比表：每行一个维度，每列一个模型
- 行：per-token KV (FP16)、KV @128K (FP16)、weight (FP16)、min cards on h200-141gb (估算)、官方 recipe 链接

“min cards on h200-141gb” 估算：取 h200 显存 = 141 GB，按 fp16 weight ÷ (141 × mem_util(0.85) - runtime(4)) 上取整。仅作为粗略指标。

- [ ] **Step 12.1: 写 `src/islands/ComparePanel.tsx`**

```tsx
import * as React from 'react';
import { useEffect, useState } from 'react';
import type { Model, GPU } from '../lib/schema';
import { kvPerTokenPerLayer } from '../lib/kv-formulas';
import { totalWeightBytes } from '../lib/weights';
import { formatBytes } from '../lib/format';

interface Props {
  models: Model[];
  gpus: GPU[];
  i18n: Record<string, string>;
}

const MAX = 4;

function readSelected(): string[] {
  if (typeof window === 'undefined') return [];
  const raw = new URL(window.location.href).searchParams.get('models');
  if (!raw) return [];
  return raw.split(',').filter(Boolean).slice(0, MAX);
}

function writeSelected(slugs: string[]): void {
  const url = new URL(window.location.href);
  if (slugs.length === 0) url.searchParams.delete('models');
  else url.searchParams.set('models', slugs.join(','));
  history.replaceState(null, '', `${url.pathname}?${url.searchParams.toString()}`.replace(/\?$/, ''));
}

function minCards(model: Model, gpu: GPU): number {
  const weight = totalWeightBytes(model, 'fp16');
  const usable = (gpu.memory.capacity_gb * (1024 ** 3) * 0.85) - (gpu.runtime_overhead_gb.vllm * (1024 ** 3));
  if (usable <= 0) return Infinity;
  return Math.max(1, Math.ceil(weight / usable));
}

export default function ComparePanel({ models, gpus, i18n }: Props): React.ReactElement {
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => { setSelected(readSelected()); }, []);
  useEffect(() => { writeSelected(selected); }, [selected]);

  const toggle = (slug: string): void => {
    setSelected((prev) => prev.includes(slug)
      ? prev.filter((s) => s !== slug)
      : prev.length >= MAX ? prev : [...prev, slug]);
  };

  const h200 = gpus.find((g) => g.slug === 'h200-141gb');
  const chosen = selected
    .map((slug) => models.find((m) => m.slug === slug))
    .filter((m): m is Model => m != null);

  return (
    <div>
      <div className="mb-4">
        <p className="text-sm muted mb-2">{i18n.compare_pick_models}</p>
        <div className="flex flex-wrap gap-2">
          {models.map((m) => (
            <button
              key={m.slug}
              type="button"
              onClick={() => toggle(m.slug)}
              className={'px-2 py-1 rounded text-xs border ' +
                (selected.includes(m.slug)
                  ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] border-[var(--color-accent)]'
                  : 'border-[var(--color-border)] muted')}
            >
              {m.display_name}
            </button>
          ))}
          {selected.length > 0 && (
            <button type="button" onClick={() => setSelected([])} className="text-xs underline muted ml-2">
              {i18n.compare_clear}
            </button>
          )}
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--color-border)' }}>
                <th className="text-left p-2 muted font-normal">—</th>
                {chosen.map((m) => <th key={m.slug} className="text-left p-2 font-semibold">{m.display_name}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2 muted">{i18n.compare_row_per_token_kv}</td>
                {chosen.map((m) => {
                  const perTok = kvPerTokenPerLayer(m, 'fp16').bytes_per_token_per_layer * m.architecture.num_layers;
                  return <td key={m.slug} className="p-2 font-mono">{formatBytes(perTok)}</td>;
                })}
              </tr>
              <tr>
                <td className="p-2 muted">{i18n.compare_row_kv_at_128k}</td>
                {chosen.map((m) => {
                  const perTok = kvPerTokenPerLayer(m, 'fp16').bytes_per_token_per_layer * m.architecture.num_layers;
                  return <td key={m.slug} className="p-2 font-mono">{formatBytes(perTok * 128_000)}</td>;
                })}
              </tr>
              <tr>
                <td className="p-2 muted">{i18n.compare_row_weight_fp16}</td>
                {chosen.map((m) => <td key={m.slug} className="p-2 font-mono">{formatBytes(totalWeightBytes(m, 'fp16'))}</td>)}
              </tr>
              {h200 && (
                <tr>
                  <td className="p-2 muted">{i18n.compare_row_min_cards_h200}</td>
                  {chosen.map((m) => <td key={m.slug} className="p-2 font-mono">{minCards(m, h200)}</td>)}
                </tr>
              )}
              <tr>
                <td className="p-2 muted">{i18n.compare_row_recipes}</td>
                {chosen.map((m) => (
                  <td key={m.slug} className="p-2 text-xs space-x-2">
                    {m.deployment_recipes.flatMap((r) => [
                      r.sglang_url && <a key={`${r.gpu}-sg`} href={r.sglang_url} target="_blank" rel="noopener">SGLang ↗</a>,
                      r.vllm_url && <a key={`${r.gpu}-vl`} href={r.vllm_url} target="_blank" rel="noopener">vLLM ↗</a>,
                    ]).filter(Boolean)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 12.2: 修改 `src/pages/[lang]/compare.astro`**

完整替换为：

```astro
---
import SiteShell from '../../components/SiteShell.astro';
import ComparePanel from '../../islands/ComparePanel.tsx';
import { loadAllModels, loadAllGpus } from '../../lib/site-data';
import { LOCALES, type Locale, t, type StringKey } from '../../lib/i18n';

export function getStaticPaths() {
  return LOCALES.map((lang) => ({ params: { lang } }));
}

const lang = Astro.params.lang as Locale;
const models = loadAllModels().map((e) => e.model);
const gpus = loadAllGpus();

const compareKeys: StringKey[] = [
  'compare_pick_models','compare_clear',
  'compare_row_per_token_kv','compare_row_kv_at_128k','compare_row_weight_fp16','compare_row_min_cards_h200','compare_row_recipes',
];
const i18n: Record<string, string> = {};
for (const k of compareKeys) i18n[k] = t(lang, k);
---

<SiteShell locale={lang} pathWithoutLocale="/compare" title={t(lang, 'nav_compare')}>
  <h1 class="text-2xl font-bold mb-4">{t(lang, 'nav_compare')}</h1>
  <ComparePanel client:load models={models} gpus={gpus} i18n={i18n} />
</SiteShell>
```

- [ ] **Step 12.3: typecheck + build**

```bash
pnpm typecheck && pnpm build
```
Expected: 通过；compare 页 HTML 含 island marker。

- [ ] **Step 12.4: Commit**

```bash
git add src/islands/ComparePanel.tsx 'src/pages/[lang]/compare.astro'
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(compare): URL-driven ComparePanel with side-by-side numeric table (M4 task 12)"
```

---

## Task 13: FeedbackButton + 嵌入 KVTable / RecipeTable / 详情页 footer

**Files:**
- Create: `src/islands/FeedbackButton.tsx`
- Modify: `src/components/KVTable.astro`
- Modify: `src/components/RecipeTable.astro`
- Modify: `src/pages/[lang]/models/[slug].astro`

FeedbackButton 是 React island；模态框内填问题类型 + 备注，submit 跳 prefilled GitHub issue URL。

- [ ] **Step 13.1: 写 `src/islands/FeedbackButton.tsx`**

```tsx
import * as React from 'react';
import { useState } from 'react';
import { buildIssueUrl, type FeedbackKind, type FeedbackContext } from '../lib/feedback-url';

interface Props {
  context: Omit<FeedbackContext, 'current_url' | 'kind' | 'notes'>;
  defaultKind: FeedbackKind;
  i18n: {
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
  };
}

const KIND_OPTIONS: FeedbackKind[] = ['data-correction', 'recipe-stale', 'formula-mismatch', 'dead-link'];

export default function FeedbackButton({ context, defaultKind, i18n }: Props): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>(defaultKind);
  const [notes, setNotes] = useState('');

  const submit = (): void => {
    const url = buildIssueUrl({
      ...context,
      kind,
      current_url: typeof window !== 'undefined' ? window.location.href : '',
      notes: notes || undefined,
    });
    window.open(url, '_blank', 'noopener');
    setOpen(false);
  };

  const kindLabel = (k: FeedbackKind): string => {
    const map: Record<FeedbackKind, string> = {
      'data-correction': i18n.kind_data_correction,
      'recipe-stale': i18n.kind_recipe_stale,
      'formula-mismatch': i18n.kind_formula_mismatch,
      'dead-link': i18n.kind_dead_link,
    };
    return map[k];
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs muted hover:text-[var(--color-accent)] ml-2"
        aria-label={i18n.open}
      >
        🚩
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setOpen(false)}
        >
          <div className="card p-4 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold mb-3">{i18n.title}</h3>
            <label className="block text-xs mb-3">
              <span className="muted block mb-1">{i18n.kind_label}</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as FeedbackKind)} className="card px-2 py-1 w-full">
                {KIND_OPTIONS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
              </select>
            </label>
            <label className="block text-xs mb-3">
              <span className="muted block mb-1">{i18n.notes_label}</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="card px-2 py-1 w-full text-xs" />
            </label>
            <div className="flex gap-2 justify-end text-sm">
              <button type="button" onClick={() => setOpen(false)} className="muted px-3 py-1">{i18n.cancel}</button>
              <button type="button" onClick={submit} className="px-3 py-1 rounded bg-[var(--color-accent)] text-white">{i18n.submit}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
```

- [ ] **Step 13.2: 修改 `src/components/KVTable.astro`**

在 `<h2>{t(locale, 'kv_table_heading')}</h2>` 那行替换为：

```astro
<div class="flex items-center">
  <h2 class="text-xl font-semibold mb-2">{t(locale, 'kv_table_heading')}</h2>
  <FeedbackButton
    client:visible
    context={{ section: `kv-table model=${entry.model.slug}`, model_slug: entry.model.slug }}
    defaultKind="data-correction"
    i18n={{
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
    }}
  />
</div>
```

并在 frontmatter import 区追加：

```ts
import FeedbackButton from '../islands/FeedbackButton.tsx';
```

- [ ] **Step 13.3: 修改 `src/components/RecipeTable.astro`**

在每条 `<td class="p-2 space-x-3">` 行内（包含 sglang/vllm 链接）末尾追加 FeedbackButton：

```astro
<FeedbackButton
  client:visible
  context={{ section: `recipe model=${model.slug} gpu=${r.gpu}`, model_slug: model.slug, gpu_slug: r.gpu }}
  defaultKind="recipe-stale"
  i18n={{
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
  }}
/>
```

frontmatter 加 import：

```ts
import FeedbackButton from '../islands/FeedbackButton.tsx';
```

- [ ] **Step 13.4: 详情页底部加全局反馈链接**

在 `src/pages/[lang]/models/[slug].astro` 的 `</SiteShell>` 之前插入：

```astro
<div class="my-6 text-center">
  <FeedbackButton
    client:visible
    context={{ section: `page model=${entry.model.slug}`, model_slug: entry.model.slug }}
    defaultKind="data-correction"
    i18n={{
      open: t(lang, 'feedback_open_button'),
      title: t(lang, 'feedback_modal_title'),
      kind_label: t(lang, 'feedback_kind_label'),
      kind_data_correction: t(lang, 'feedback_kind_data_correction'),
      kind_recipe_stale: t(lang, 'feedback_kind_recipe_stale'),
      kind_formula_mismatch: t(lang, 'feedback_kind_formula_mismatch'),
      kind_dead_link: t(lang, 'feedback_kind_dead_link'),
      notes_label: t(lang, 'feedback_notes_label'),
      submit: t(lang, 'feedback_submit'),
      cancel: t(lang, 'feedback_cancel'),
    }}
  />
</div>
```

frontmatter 加 import：

```ts
import FeedbackButton from '../../../islands/FeedbackButton.tsx';
```

- [ ] **Step 13.5: typecheck + build**

```bash
pnpm typecheck && pnpm build
```
Expected: 通过。每个 🚩 用 `client:visible` 按需 hydrate，不影响首屏。

- [ ] **Step 13.6: Commit**

```bash
git add src/islands/FeedbackButton.tsx src/components/KVTable.astro src/components/RecipeTable.astro 'src/pages/[lang]/models/[slug].astro'
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(feedback): FeedbackButton island + 3 placement points (KV/recipe/page) (M4 task 13)"
```

---

## Task 14: 收尾 — 扩展 build smoke + 全量验证

**Files:**
- Modify: `tests/build.test.ts`

加几个断言验证 M4 hydration markers 出现在 build output 中。

- [ ] **Step 14.1: 在 `tests/build.test.ts` 末尾追加新 describe**

```ts
describe('M4 hydration markers', () => {
  it('model detail page has DeploymentExplorer island', () => {
    const html = readFileSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'), 'utf-8');
    expect(html).toMatch(/astro-island/);
  });

  it('compare page has ComparePanel island', () => {
    const html = readFileSync(resolve(DIST, 'zh/compare/index.html'), 'utf-8');
    expect(html).toMatch(/astro-island/);
  });

  it('detail page contains KV calc tab i18n strings', () => {
    const html = readFileSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'), 'utf-8');
    expect(html).toContain('KV 预算/卡');
  });

  it('detail page contains preset chip labels', () => {
    const html = readFileSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'), 'utf-8');
    expect(html).toContain('Low Latency');
    expect(html).toContain('Balanced');
    expect(html).toContain('High Throughput');
  });
});
```

- [ ] **Step 14.2: 全量本地验证**

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm validate
pnpm derived
pnpm build
```
所有 exit 0。`pnpm test` 应 ~131+ 通过。

- [ ] **Step 14.3: 验证 dist 大小合理**

```bash
du -sh dist/
ls -lh dist/_astro/ | head -10
```
Expected: dist/ 总量 < 5 MB；最大单 chunk（recharts vendor）应 < 250 KB gz。

- [ ] **Step 14.4: Commit**

```bash
git add tests/build.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "test(build): assert M4 hydration markers + preset chip labels (M4 task 14)"
```

- [ ] **Step 14.5: M4 完成提示**

输出：
```
✓ M4 交互 islands 完成。
  - DeploymentExplorer (KV calc + Agent sim 双 tab) 在模型详情页
  - ComparePanel (URL-驱动多模型对比) 在 /compare
  - FeedbackButton 嵌入 KVTable / RecipeTable / 详情页底
  - URL ↔ state 同步完整
  - preset chips (Low Latency / Balanced / High Throughput) 一键应用
  - Recharts KV 增长曲线 + OOM compare callouts

下一步：M5 全量数据 + HF cross-check + Giscus + 上线。
       请重新运行 superpowers:writing-plans。
```

---

## 后续里程碑

| 里程碑 | 主要交付 | Spec 引用 |
|---|---|---|
| **M5 · 全量数据 + 上线** | 其余 9 模型 + 4 GPU YAML、HF cross-check 脚本、Giscus 嵌入、launch-checklist 全过、Cloudflare Pages 部署 | §1.4–1.5 §5.1 第 2 层 §5.2 兜底 §5.4 §7-M5 |
