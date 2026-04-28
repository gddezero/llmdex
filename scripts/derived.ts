#!/usr/bin/env tsx
/**
 * Reads data/models/*.yaml, computes per-model derived numbers
 * (KV table + weight bytes per quant), writes dist-data/derived.json.
 *
 * Exit 0 = wrote artifact; 1 = at least one model failed; 2 = system error.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ModelSchema } from '../src/lib/schema';
import { loadAllInDir } from '../src/lib/load';
import { buildKvTable } from '../src/lib/context-tiers';
import { totalWeightBytes } from '../src/lib/weights';
import { kvPerTokenPerLayer } from '../src/lib/kv-formulas';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const MODELS_DIR = resolve(ROOT, 'data/models');
const OUT_DIR = resolve(ROOT, 'dist-data');
const OUT_FILE = resolve(OUT_DIR, 'derived.json');

interface DerivedModel {
  kv_table: ReturnType<typeof buildKvTable>;
  weight_bytes: { fp16: number; fp8: number; int4: number };
  kv_source: { fp16: string; fp8: string; int4: string };
}

function main(): void {
  const items = loadAllInDir<unknown>(MODELS_DIR);
  const out: { generated_at: string; models: Record<string, DerivedModel> } = {
    generated_at: new Date().toISOString(),
    models: {},
  };
  const failures: string[] = [];

  for (const item of items) {
    const parsed = ModelSchema.safeParse(item.data);
    if (!parsed.success) {
      failures.push(
        `${item.path}: ${parsed.error.issues.map((i: { message: string }) => i.message).join('; ')}`,
      );
      continue;
    }
    const model = parsed.data;
    out.models[model.slug] = {
      kv_table: buildKvTable(model),
      weight_bytes: {
        fp16: totalWeightBytes(model, 'fp16'),
        fp8: totalWeightBytes(model, 'fp8'),
        int4: totalWeightBytes(model, 'int4'),
      },
      kv_source: {
        fp16: kvPerTokenPerLayer(model, 'fp16').source,
        fp8: kvPerTokenPerLayer(model, 'fp8').source,
        int4: kvPerTokenPerLayer(model, 'int4').source,
      },
    };
  }

  if (failures.length > 0) {
    for (const f of failures) console.error(`✗ ${f}`);
    process.exit(1);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + '\n', 'utf-8');
  const count = Object.keys(out.models).length;
  console.log(`✓ Wrote ${OUT_FILE} (${count} models)`);
  process.exit(0);
}

main();
