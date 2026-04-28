import { describe, it, expect } from 'vitest';
import { validateParallelism, type ParallelismIssue } from '../src/lib/parallelism';
import type { ParallelismPlan } from '../src/lib/weights';
import type { Model } from '../src/lib/schema';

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
    expect(issues.map((i: ParallelismIssue) => i.code)).toContain('world_size_mismatch');
  });

  it('EP > 1 on dense rejects', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 8, TP: 1, EP: 8, DP: 1 });
    expect(issues.map((i: ParallelismIssue) => i.code)).toContain('ep_on_non_moe');
  });

  it('EP > num_experts rejects', () => {
    const issues = validateParallelism(moeModel(4), { num_cards: 8, TP: 1, EP: 8, DP: 1 });
    expect(issues.map((i: ParallelismIssue) => i.code)).toContain('ep_exceeds_experts');
  });

  it('EP not dividing num_experts rejects', () => {
    const issues = validateParallelism(moeModel(10), { num_cards: 4, TP: 1, EP: 4, DP: 1 });
    expect(issues.map((i: ParallelismIssue) => i.code)).toContain('ep_not_divisor_of_experts');
  });

  it('TP > num_kv_heads on GQA rejects', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 16, TP: 16, EP: 1, DP: 1 });
    expect(issues.map((i: ParallelismIssue) => i.code)).toContain('tp_exceeds_kv_heads');
  });

  it('TP not dividing num_kv_heads on GQA rejects', () => {
    const issues = validateParallelism(denseModel(), { num_cards: 3, TP: 3, EP: 1, DP: 1 });
    expect(issues.map((i: ParallelismIssue) => i.code)).toContain('tp_not_divisor_of_heads');
  });

  it('TP > num_attention_heads on MHA rejects', () => {
    const m = denseModel();
    m.architecture.attention = 'mha';
    m.architecture.num_kv_heads = 32;
    const issues = validateParallelism(m, { num_cards: 64, TP: 64, EP: 1, DP: 1 });
    expect(issues.map((i: ParallelismIssue) => i.code)).toContain('tp_exceeds_heads');
  });
});
