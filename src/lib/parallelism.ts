import type { Model } from './schema';
import type { ParallelismPlan } from './weights';

export type ParallelismIssueCode =
  | 'world_size_mismatch'
  | 'world_size_exceeds_cards'
  | 'ep_exceeds_experts'
  | 'ep_on_non_moe'
  | 'ep_not_divisor_of_experts'
  | 'tp_exceeds_heads'
  | 'tp_exceeds_kv_heads'
  | 'tp_not_divisor_of_heads';

export interface ParallelismIssue {
  code: ParallelismIssueCode;
  message: string;
}

export function validateParallelism(model: Model, plan: ParallelismPlan): ParallelismIssue[] {
  const issues: ParallelismIssue[] = [];
  const worldSize = plan.TP * plan.EP * plan.DP;

  if (worldSize > plan.num_cards) {
    issues.push({
      code: 'world_size_exceeds_cards',
      message: `world_size ${worldSize} exceeds num_cards ${plan.num_cards}`,
    });
  } else if (worldSize !== plan.num_cards) {
    issues.push({
      code: 'world_size_mismatch',
      message: `TP × EP × DP (${plan.TP} × ${plan.EP} × ${plan.DP} = ${worldSize}) must equal num_cards (${plan.num_cards})`,
    });
  }

  // EP checks
  if (plan.EP > 1 && model.architecture.type !== 'moe') {
    issues.push({
      code: 'ep_on_non_moe',
      message: `EP=${plan.EP} > 1 only allowed for MoE models, got ${model.architecture.type}`,
    });
  }
  if (model.architecture.moe) {
    const ne = model.architecture.moe.num_experts;
    if (plan.EP > ne) {
      issues.push({
        code: 'ep_exceeds_experts',
        message: `EP (${plan.EP}) cannot exceed num_experts (${ne})`,
      });
    }
    if (plan.EP > 1 && ne % plan.EP !== 0) {
      issues.push({
        code: 'ep_not_divisor_of_experts',
        message: `EP (${plan.EP}) must divide num_experts (${ne})`,
      });
    }
  }

  // TP checks
  const tpHeadCap = model.architecture.attention === 'gqa'
    ? model.architecture.num_kv_heads
    : model.architecture.num_attention_heads;
  const tpHeadCapName = model.architecture.attention === 'gqa' ? 'num_kv_heads' : 'num_attention_heads';

  if (plan.TP > tpHeadCap) {
    issues.push({
      code: model.architecture.attention === 'gqa' ? 'tp_exceeds_kv_heads' : 'tp_exceeds_heads',
      message: `TP (${plan.TP}) exceeds ${tpHeadCapName} (${tpHeadCap})`,
    });
  } else if (tpHeadCap % plan.TP !== 0) {
    issues.push({
      code: 'tp_not_divisor_of_heads',
      message: `TP (${plan.TP}) must divide ${tpHeadCapName} (${tpHeadCap})`,
    });
  }

  return issues;
}
