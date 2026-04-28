import { describe, it, expect } from 'vitest';
import { formatBytes } from '../src/lib/format';

describe('formatBytes', () => {
  const cases: Array<[number, string]> = [
    [0, '0 B'],
    [512, '512 B'],
    [1024, '1.00 KB'],
    [1536, '1.50 KB'],
    [1024 * 1024, '1.00 MB'],
    [1024 * 1024 * 1024, '1.00 GB'],
    [1024 * 1024 * 1024 * 1024, '1.00 TB'],
  ];
  for (const [input, expected] of cases) {
    it(`formats ${input} → ${expected}`, () => {
      expect(formatBytes(input)).toBe(expected);
    });
  }

  it('uses 1 decimal when value >= 10', () => {
    expect(formatBytes(15.5 * 1024 * 1024 * 1024)).toBe('15.5 GB');
  });

  it('uses 0 decimals when value >= 100', () => {
    expect(formatBytes(132 * 1024 * 1024 * 1024)).toBe('132 GB');
  });

  it('throws on negative', () => {
    expect(() => formatBytes(-1)).toThrow(/non-negative/);
  });
});
