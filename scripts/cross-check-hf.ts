#!/usr/bin/env tsx
/**
 * Compare YAML model fields against HuggingFace config.json.
 * Exit 0 if all match (or HF unreachable). Exit 1 if any mismatch.
 */
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ModelSchema, type Model } from '../src/lib/schema';
import { loadAllInDir } from '../src/lib/load';

export interface CrossCheckIssue {
  slug: string;
  field: string;
  yaml_value: unknown;
  hf_value: unknown;
}

interface HfConfig {
  num_hidden_layers?: number;
  hidden_size?: number;
  num_attention_heads?: number;
  num_key_value_heads?: number;
  vocab_size?: number;
}

export function compareConfigs(model: Model, hf: HfConfig): CrossCheckIssue[] {
  const issues: CrossCheckIssue[] = [];
  const arch = model.architecture;

  if (hf.num_hidden_layers != null && hf.num_hidden_layers !== arch.num_layers) {
    issues.push({ slug: model.slug, field: 'num_layers', yaml_value: arch.num_layers, hf_value: hf.num_hidden_layers });
  }
  if (hf.hidden_size != null && hf.hidden_size !== arch.hidden_size) {
    issues.push({ slug: model.slug, field: 'hidden_size', yaml_value: arch.hidden_size, hf_value: hf.hidden_size });
  }
  if (hf.num_attention_heads != null && hf.num_attention_heads !== arch.num_attention_heads) {
    issues.push({ slug: model.slug, field: 'num_attention_heads', yaml_value: arch.num_attention_heads, hf_value: hf.num_attention_heads });
  }
  if (hf.num_key_value_heads != null && hf.num_key_value_heads !== arch.num_kv_heads) {
    issues.push({ slug: model.slug, field: 'num_kv_heads', yaml_value: arch.num_kv_heads, hf_value: hf.num_key_value_heads });
  }
  if (hf.vocab_size != null && hf.vocab_size !== arch.vocab_size) {
    issues.push({ slug: model.slug, field: 'vocab_size', yaml_value: arch.vocab_size, hf_value: hf.vocab_size });
  }
  return issues;
}

async function fetchHfConfig(hfRepo: string): Promise<HfConfig | null> {
  const url = `https://huggingface.co/${hfRepo}/raw/main/config.json`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'llmdex-cross-check' } });
    if (!res.ok) return null;
    return (await res.json()) as HfConfig;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const ROOT = resolve(__dirname, '..');
  const MODELS_DIR = resolve(ROOT, 'data/models');

  const items = loadAllInDir<unknown>(MODELS_DIR);
  let totalIssues = 0;
  let totalUnreachable = 0;

  for (const item of items) {
    const parsed = ModelSchema.safeParse(item.data);
    if (!parsed.success) continue;
    const model = parsed.data;
    const hf = await fetchHfConfig(model.hf_repo);
    if (hf == null) {
      console.warn(`[unreachable] ${model.slug} (${model.hf_repo})`);
      totalUnreachable++;
      continue;
    }
    const issues = compareConfigs(model, hf);
    if (issues.length === 0) {
      console.log(`[ok] ${model.slug}`);
    } else {
      for (const it of issues) {
        console.error(`[mismatch] ${model.slug}.${it.field}: yaml=${it.yaml_value} hf=${it.hf_value}`);
      }
      totalIssues += issues.length;
    }
  }

  console.log(`\n--- Summary ---`);
  console.log(`Models: ${items.length}, mismatches: ${totalIssues}, unreachable: ${totalUnreachable}`);

  process.exit(totalIssues > 0 ? 1 : 0);
}

const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] === __filename) {
  void main();
}
