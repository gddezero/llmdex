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
    const params = encodeExplorerState(s, defaults);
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
    const params = encodeExplorerState(s, defaults);
    const back = decodeExplorerState(params, defaults);
    expect(back).toEqual(s);
  });
});

describe('encodeExplorerState · omit defaults', () => {
  it('emits empty params when state matches defaults', () => {
    const params = encodeExplorerState(defaults, defaults);
    expect(params.toString()).toBe('');
  });

  it('emits only changed fields', () => {
    const s = { ...defaults, TP: 4, kv_quant: 'fp8' as const };
    const params = encodeExplorerState(s, defaults);
    expect(params.get('tp')).toBe('4');
    expect(params.get('kvq')).toBe('fp8');
    expect(params.get('gpu')).toBeNull();
    expect(params.get('n')).toBeNull();
    expect(params.get('util')).toBeNull();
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
