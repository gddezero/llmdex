import type { Model, GPU, QuantLevel } from './schema';
import { perCardWeightBytes, type ParallelismPlan } from './weights';

export type FrameworkName = 'vllm' | 'sglang' | 'trtllm';

export const DEFAULT_MEM_UTIL = 0.85;
export const DEFAULT_PER_CARD_ACTIVATION_OVERHEAD_GB = 2.0;
const BYTES_PER_GIB = 1024 ** 3;

export interface BudgetInputs {
  model: Model;
  gpu: GPU;
  plan: ParallelismPlan;
  weightQuant: QuantLevel;
  framework: FrameworkName;
  memUtil?: number;
  activationOverheadRatio?: number;
  perCardActivationOverheadGb?: number;
}

export interface BudgetBreakdown {
  per_card_total_bytes: number;
  per_card_after_util_bytes: number;
  per_card_weight_bytes: number;
  per_card_runtime_overhead_bytes: number;
  per_card_activation_overhead_bytes: number;
  per_card_kv_budget_bytes: number;
  cluster_kv_total_bytes: number;
  fits: boolean;
}

export function computeBudget(inputs: BudgetInputs): BudgetBreakdown {
  const memUtil = inputs.memUtil ?? DEFAULT_MEM_UTIL;
  const activationGb = inputs.perCardActivationOverheadGb ?? DEFAULT_PER_CARD_ACTIVATION_OVERHEAD_GB;
  const perCardTotal = inputs.gpu.memory.capacity_gb * BYTES_PER_GIB;
  const perCardAfterUtil = perCardTotal * memUtil;
  const perCardWeight = perCardWeightBytes(
    inputs.model,
    inputs.weightQuant,
    inputs.plan,
    inputs.activationOverheadRatio,
  );
  const perCardRuntime = inputs.gpu.runtime_overhead_gb[inputs.framework] * BYTES_PER_GIB;
  const perCardActivation = activationGb * BYTES_PER_GIB;
  const perCardKv = perCardAfterUtil - perCardWeight - perCardRuntime - perCardActivation;
  const fits = perCardKv > 0;
  const clusterKv = fits ? perCardKv * inputs.plan.num_cards : 0;

  return {
    per_card_total_bytes: perCardTotal,
    per_card_after_util_bytes: perCardAfterUtil,
    per_card_weight_bytes: perCardWeight,
    per_card_runtime_overhead_bytes: perCardRuntime,
    per_card_activation_overhead_bytes: perCardActivation,
    per_card_kv_budget_bytes: perCardKv,
    cluster_kv_total_bytes: clusterKv,
    fits,
  };
}

export interface CapacityScenario {
  label: 'single_long' | 'medium' | 'short_many';
  sessions: number;
  context_per_session: number;
}

const CAPACITY_SESSIONS: ReadonlyArray<{ label: CapacityScenario['label']; sessions: number }> = [
  { label: 'single_long', sessions: 1 },
  { label: 'medium', sessions: 32 },
  { label: 'short_many', sessions: 1024 },
];

export function translateCapacity(
  budget: BudgetBreakdown,
  perTokenKvBytes: number,
): CapacityScenario[] {
  return CAPACITY_SESSIONS.map(({ label, sessions }) => ({
    label,
    sessions,
    context_per_session: budget.cluster_kv_total_bytes > 0 && perTokenKvBytes > 0
      ? Math.floor(budget.cluster_kv_total_bytes / (sessions * perTokenKvBytes))
      : 0,
  }));
}
