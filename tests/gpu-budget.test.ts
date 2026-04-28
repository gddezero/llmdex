import { describe, it, expect } from 'vitest';
import { computeBudget, DEFAULT_MEM_UTIL, translateCapacity } from '../src/lib/gpu-budget';
import type { GPU, Model } from '../src/lib/schema';
import type { ParallelismPlan } from '../src/lib/weights';
import type { BudgetBreakdown, CapacityScenario } from '../src/lib/gpu-budget';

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
    const big: Model = { ...smallModel(), params: { total: 100_000_000_000, active: 100_000_000_000, embedding: 1000 } };
    const b = computeBudget({ model: big, gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm' });
    expect(b.fits).toBe(false);
    expect(b.cluster_kv_total_bytes).toBe(0);
  });

  it('memUtil override respected', () => {
    const b = computeBudget({ model: smallModel(), gpu: h200, plan, weightQuant: 'fp16', framework: 'vllm', memUtil: 0.95 });
    expect(b.per_card_after_util_bytes).toBeCloseTo(141 * GiB * 0.95, -3);
  });
});

describe('translateCapacity', () => {
  const fakeBudget: BudgetBreakdown = {
    per_card_total_bytes: 0,
    per_card_after_util_bytes: 0,
    per_card_weight_bytes: 0,
    per_card_runtime_overhead_bytes: 0,
    per_card_activation_overhead_bytes: 0,
    per_card_kv_budget_bytes: 0,
    cluster_kv_total_bytes: 568 * (1024 ** 3),
    fits: true,
  };

  it('returns 3 scenarios in order', () => {
    const scenarios = translateCapacity(fakeBudget, 144 * 1024);
    expect(scenarios.map((s: CapacityScenario) => s.label)).toEqual(['single_long', 'medium', 'short_many']);
  });

  it('single_long sessions=1, context = floor(total / per_token)', () => {
    const perTok = 144 * 1024;
    const scenarios = translateCapacity(fakeBudget, perTok);
    const single = scenarios.find((s: CapacityScenario) => s.label === 'single_long')!;
    expect(single.sessions).toBe(1);
    expect(single.context_per_session).toBe(Math.floor((568 * 1024 ** 3) / perTok));
  });

  it('medium uses 32 sessions', () => {
    const m = translateCapacity(fakeBudget, 144 * 1024).find((s: CapacityScenario) => s.label === 'medium')!;
    expect(m.sessions).toBe(32);
  });

  it('short_many uses 1024 sessions', () => {
    const m = translateCapacity(fakeBudget, 144 * 1024).find((s: CapacityScenario) => s.label === 'short_many')!;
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
