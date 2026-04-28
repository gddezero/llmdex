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
