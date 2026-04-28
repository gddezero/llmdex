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
