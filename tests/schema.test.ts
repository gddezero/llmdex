import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { ZodIssue } from 'zod';
import { ModelSchema, GPUSchema } from '../src/lib/schema';
import { loadYaml, loadAllInDir } from '../src/lib/load';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) =>
  parseYaml(readFileSync(resolvePath(__dirname, 'fixtures', name), 'utf-8'));

describe('ModelSchema', () => {
  it('parses a minimal valid dense model fixture', () => {
    const data = fixture('valid-dense.yaml');
    const result = ModelSchema.safeParse(data);
    expect(result.success).toBe(true);
  });
});

describe('ModelSchema cross-field constraints', () => {
  it('parses MoE + MLA model', () => {
    const data = fixture('valid-moe-mla.yaml');
    const result = ModelSchema.safeParse(data);
    expect(result.success).toBe(true);
  });

  it('rejects attention=mla without mla subsection', () => {
    const data = fixture('invalid-missing-mla.yaml');
    const result = ModelSchema.safeParse(data);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((i: ZodIssue) => i.message).join(' | ');
      expect(messages).toMatch(/mla.*required/i);
    }
  });

  it('rejects num_experts_per_token > num_experts', () => {
    const data = fixture('invalid-experts-per-token.yaml');
    const result = ModelSchema.safeParse(data);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((i: ZodIssue) => i.message).join(' | ');
      expect(messages).toMatch(/experts_per_token/i);
    }
  });

  it('rejects params.embedding > params.total', () => {
    const data = fixture('invalid-embedding-gt-total.yaml');
    const result = ModelSchema.safeParse(data);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((i: ZodIssue) => i.message).join(' | ');
      expect(messages).toMatch(/embedding.*<=.*total/);
    }
  });
});

describe('GPUSchema', () => {
  it('parses a valid GPU fixture', () => {
    const data = fixture('valid-gpu.yaml');
    const result = GPUSchema.safeParse(data);
    expect(result.success).toBe(true);
  });

  it('rejects unknown form_factor', () => {
    const data = fixture('valid-gpu.yaml') as { form_factor: string };
    data.form_factor = 'unknown-factor';
    const result = GPUSchema.safeParse(data);
    expect(result.success).toBe(false);
  });

  it('rejects negative capacity_gb', () => {
    const data = fixture('valid-gpu.yaml') as { memory: { capacity_gb: number } };
    data.memory.capacity_gb = -1;
    const result = GPUSchema.safeParse(data);
    expect(result.success).toBe(false);
  });
});

describe('YAML loader', () => {
  const fixturesDir = resolvePath(__dirname, 'fixtures');

  it('loadYaml parses a single file', () => {
    const data = loadYaml<{ slug: string }>(resolvePath(fixturesDir, 'valid-dense.yaml'));
    expect(data).toMatchObject({ slug: 'gemma-4-test' });
  });

  it('loadAllInDir returns all yaml files with paths', () => {
    const items = loadAllInDir(fixturesDir);
    const paths = items.map((i: { path: string }) => i.path).sort();
    expect(paths.length).toBeGreaterThanOrEqual(3);
    expect(paths.every((p: string) => p.endsWith('.yaml'))).toBe(true);
  });
});
