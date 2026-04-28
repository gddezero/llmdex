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
