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
    expect(kvBytesPerTokenPerLayer(arch, 'fp16')).toBe(4096);
  });

  it('MQA always uses 1 head', () => {
    const arch = { ...baseArch, attention: 'mqa' as const, num_kv_heads: 4 };
    expect(kvBytesPerTokenPerLayer(arch, 'fp16')).toBe(512);
  });
});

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
  it('hybrid uses GQA approximation (2 × num_kv_heads × head_dim × bpe)', () => {
    const arch = { ...baseArch, attention: 'hybrid' as const, num_kv_heads: 16, head_dim: 256 };
    // 2 × 16 × 256 × 2 = 16384
    expect(kvBytesPerTokenPerLayer(arch, 'fp16')).toBe(16384);
  });
});

import { kvPerTokenPerLayer, type KvFormulaResult } from '../src/lib/kv-formulas';

function makeModel(overrides: Partial<Model>): Model {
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
    expect(r.bytes_per_token_per_layer).toBe(2048);
  });

  it('custom_attention_kind requires override', () => {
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
