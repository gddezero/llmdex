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
