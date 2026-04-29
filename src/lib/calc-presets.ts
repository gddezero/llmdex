export type PresetName = 'low_latency' | 'balanced' | 'high_throughput';

export interface ExplorerState {
  gpu_slug: string;
  num_cards: number;
  TP: number;
  EP: number;
  DP: number;
  weight_quant: 'fp16' | 'fp8' | 'int4';
  kv_quant: 'fp16' | 'fp8' | 'int4';
  mem_util: number;
  framework: 'vllm' | 'sglang' | 'trtllm';
  ctx: number;
  rounds: number;
  in_per: number;
  out_per: number;
  prefix_hit: number;
  concurrent: number;
  active_tab: 'kv' | 'agent';
}

export interface PresetInput {
  num_attention_heads: number;
  num_kv_heads: number;
  is_moe: boolean;
  num_experts: number;
  typical_cluster_unit: number;
}

export const PRESET_NAMES: PresetName[] = ['low_latency', 'balanced', 'high_throughput'];

export function applyPreset(name: PresetName, input: PresetInput, base: ExplorerState): ExplorerState {
  const cu = input.typical_cluster_unit;

  if (name === 'low_latency') {
    const TP = Math.min(input.num_kv_heads, cu);
    return { ...base, TP, EP: 1, DP: 1, concurrent: 1, prefix_hit: 0, num_cards: TP };
  }

  if (name === 'balanced') {
    const TP = cu;
    const EP = input.is_moe ? Math.min(input.num_experts, cu) : 1;
    const DP = 1;
    return { ...base, TP, EP, DP, concurrent: 8, prefix_hit: 0.5, num_cards: TP * EP * DP };
  }

  // high_throughput
  const TP = Math.max(1, Math.floor(cu / 2));
  const EP = 1;
  const DP = 2;
  return { ...base, TP, EP, DP, concurrent: 32, prefix_hit: 0.8, num_cards: TP * EP * DP };
}
