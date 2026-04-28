import type { Model, QuantLevel } from './schema';
import { bytesPerElem } from './quant';

export const DEFAULT_ACTIVATION_OVERHEAD_RATIO = 0.10;

export function totalWeightBytes(
  model: Model,
  weightQuant: QuantLevel,
  activationOverheadRatio: number = DEFAULT_ACTIVATION_OVERHEAD_RATIO,
): number {
  const bpe = bytesPerElem(weightQuant);
  return model.params.total * bpe * (1 + activationOverheadRatio);
}

export interface ParallelismPlan {
  num_cards: number;
  TP: number;
  EP: number;
  DP: number;
}

function moeExpertShare(model: Model, weightQuant: QuantLevel, ratio: number): number {
  const moe = model.architecture.moe;
  if (!moe) return 0;
  const expertsLayers = model.architecture.num_layers - moe.first_k_dense_replace;
  // SwiGLU: gate + up + down = 3 matrices per FFN
  const expertParamsApprox =
    moe.num_experts * 3 * moe.expert_intermediate_size * model.architecture.hidden_size * expertsLayers;
  const expertBytes = expertParamsApprox * bytesPerElem(weightQuant) * (1 + ratio);
  const total = totalWeightBytes(model, weightQuant, ratio);
  if (total === 0) return 0;
  const share = expertBytes / total;
  return Math.max(0, Math.min(1, share));
}

export function perCardWeightBytes(
  model: Model,
  weightQuant: QuantLevel,
  plan: ParallelismPlan,
  activationOverheadRatio: number = DEFAULT_ACTIVATION_OVERHEAD_RATIO,
): number {
  if (plan.EP > 1 && model.architecture.type !== 'moe') {
    throw new Error(`perCardWeightBytes: EP=${plan.EP} only valid for MoE models`);
  }
  const total = totalWeightBytes(model, weightQuant, activationOverheadRatio);

  if (model.architecture.type === 'dense' || plan.EP === 1) {
    return total / plan.TP;
  }

  // MoE with EP > 1
  const share = moeExpertShare(model, weightQuant, activationOverheadRatio);
  const expertBytes = total * share;
  const otherBytes = total * (1 - share);
  return otherBytes / plan.TP + expertBytes / (plan.EP * plan.TP);
}
