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
    expect(out.TP).toBe(8);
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
    expect(out.EP).toBe(8);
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
