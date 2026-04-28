import { describe, it, expect } from 'vitest';
import { totalWeightBytes, perCardWeightBytes, type ParallelismPlan } from '../src/lib/weights';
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
    expect(totalWeightBytes(makeModel(8_000_000_000), 'fp16')).toBeCloseTo(17_600_000_000, -3);
  });

  it('dense fp8: total × 1 × 1.10', () => {
    expect(totalWeightBytes(makeModel(8_000_000_000), 'fp8')).toBeCloseTo(8_800_000_000, -3);
  });

  it('dense int4: total × 0.5 × 1.10', () => {
    expect(totalWeightBytes(makeModel(8_000_000_000), 'int4')).toBeCloseTo(4_400_000_000, -3);
  });

  it('MoE uses TOTAL params (not active) — 671B model loads all experts', () => {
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

describe('perCardWeightBytes · dense', () => {
  it('TP=1 → full weight on one card', () => {
    const m = makeModel(8_000_000_000);
    const plan: ParallelismPlan = { num_cards: 1, TP: 1, EP: 1, DP: 1 };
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
