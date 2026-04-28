import type { QuantLevel } from './schema';

const TABLE: Record<QuantLevel, number> = {
  fp16: 2,
  fp8: 1,
  int4: 0.5,
};

export function bytesPerElem(q: QuantLevel): number {
  return TABLE[q];
}
