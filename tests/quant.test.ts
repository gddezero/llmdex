import { describe, it, expect } from 'vitest';
import { bytesPerElem } from '../src/lib/quant';

describe('bytesPerElem', () => {
  it('returns 2 for fp16', () => {
    expect(bytesPerElem('fp16')).toBe(2);
  });
  it('returns 1 for fp8', () => {
    expect(bytesPerElem('fp8')).toBe(1);
  });
  it('returns 0.5 for int4', () => {
    expect(bytesPerElem('int4')).toBe(0.5);
  });
});
