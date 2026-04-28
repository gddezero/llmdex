import { describe, it, expect } from 'vitest';
import { buildKvTable, CONTEXT_TIERS, type KvTableRow } from '../src/lib/context-tiers';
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
    const oneK = rows.find((r: KvTableRow) => r.context_tokens === 1_000);
    expect(oneK).toBeDefined();
    expect(oneK!.fp16_bytes).toBe(131072 * 1000);
  });

  it('CONTEXT_TIERS covers 1K-1M', () => {
    expect(CONTEXT_TIERS).toEqual([1_000, 10_000, 50_000, 100_000, 200_000, 500_000, 1_000_000]);
  });

  it('row order: per_token, then tiers ascending', () => {
    const rows = buildKvTable(gqaModel);
    const orderedTiers = rows.slice(1).map((r: KvTableRow) => r.context_tokens);
    expect(orderedTiers).toEqual([...CONTEXT_TIERS]);
  });
});
