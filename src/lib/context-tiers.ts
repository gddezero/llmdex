import type { Model, QuantLevel } from './schema';
import { kvPerTokenPerLayer } from './kv-formulas';

export const CONTEXT_TIERS = [1_000, 10_000, 50_000, 100_000, 200_000, 500_000, 1_000_000] as const;
export type ContextTier = (typeof CONTEXT_TIERS)[number];

export interface KvTableRow {
  context_tokens: number | 'per_token';
  fp16_bytes: number;
  fp8_bytes: number;
  int4_bytes: number;
}

const QUANTS: readonly QuantLevel[] = ['fp16', 'fp8', 'int4'];

export function buildKvTable(model: Model): KvTableRow[] {
  const numLayers = model.architecture.num_layers;
  const perTokenTotalByQuant = new Map<QuantLevel, number>();
  for (const q of QUANTS) {
    const r = kvPerTokenPerLayer(model, q);
    perTokenTotalByQuant.set(q, r.bytes_per_token_per_layer * numLayers);
  }

  const perTokenRow: KvTableRow = {
    context_tokens: 'per_token',
    fp16_bytes: perTokenTotalByQuant.get('fp16')!,
    fp8_bytes: perTokenTotalByQuant.get('fp8')!,
    int4_bytes: perTokenTotalByQuant.get('int4')!,
  };

  const tierRows: KvTableRow[] = CONTEXT_TIERS.map((tier) => ({
    context_tokens: tier,
    fp16_bytes: perTokenTotalByQuant.get('fp16')! * tier,
    fp8_bytes: perTokenTotalByQuant.get('fp8')! * tier,
    int4_bytes: perTokenTotalByQuant.get('int4')! * tier,
  }));

  return [perTokenRow, ...tierRows];
}
