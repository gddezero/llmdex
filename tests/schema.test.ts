import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { ModelSchema } from '../src/lib/schema';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) =>
  parseYaml(readFileSync(resolve(__dirname, 'fixtures', name), 'utf-8'));

describe('ModelSchema', () => {
  it('parses a minimal valid dense model fixture', () => {
    const data = fixture('valid-dense.yaml');
    const result = ModelSchema.safeParse(data);
    expect(result.success).toBe(true);
  });
});
