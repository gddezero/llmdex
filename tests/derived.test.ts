import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

interface KnownModel {
  per_token_kv_fp16: number;
  per_token_kv_fp8: number;
  per_token_kv_int4: number;
  weight_bytes_fp16: number;
  weight_bytes_fp8: number;
  weight_bytes_int4: number;
  kv_source_fp16: string;
}

describe('derived.ts CLI', () => {
  it('produces dist-data/derived.json with all models', () => {
    execFileSync('pnpm', ['derived'], { cwd: ROOT, stdio: 'pipe' });
    const out = JSON.parse(readFileSync(resolve(ROOT, 'dist-data/derived.json'), 'utf-8'));
    expect(out.models).toHaveProperty('gemma-4-27b');
    expect(out.models).toHaveProperty('deepseek-v3.2');
    expect(typeof out.generated_at).toBe('string');
  });

  it('matches known-models.json golden fixture (regression guard)', () => {
    const known = JSON.parse(
      readFileSync(resolve(__dirname, 'fixtures/known-models.json'), 'utf-8'),
    ) as Record<string, KnownModel>;
    const out = JSON.parse(readFileSync(resolve(ROOT, 'dist-data/derived.json'), 'utf-8'));

    for (const slug of Object.keys(known)) {
      const k = known[slug]!;
      const m = out.models[slug];
      expect(m, `missing model ${slug}`).toBeDefined();
      const perToken = m.kv_table[0];
      expect(perToken.context_tokens).toBe('per_token');
      expect(perToken.fp16_bytes).toBe(k.per_token_kv_fp16);
      expect(perToken.fp8_bytes).toBe(k.per_token_kv_fp8);
      expect(perToken.int4_bytes).toBe(k.per_token_kv_int4);
      expect(m.weight_bytes.fp16).toBeCloseTo(k.weight_bytes_fp16, -3);
      expect(m.weight_bytes.fp8).toBeCloseTo(k.weight_bytes_fp8, -3);
      expect(m.weight_bytes.int4).toBeCloseTo(k.weight_bytes_int4, -3);
      expect(m.kv_source.fp16).toBe(k.kv_source_fp16);
    }
  });
});
