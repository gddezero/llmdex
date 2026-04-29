import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ModelSchema, GPUSchema, type Model, type GPU, type AttentionKind } from './schema';
import { loadAllInDir } from './load';
import type { KvTableRow } from './context-tiers';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const MODELS_DIR = resolve(ROOT, 'data/models');
const GPUS_DIR = resolve(ROOT, 'data/gpus');
const DERIVED_PATH = resolve(ROOT, 'dist-data/derived.json');

export interface ModelMeta {
  family: string;
  paramsBucket: 'lt_10b' | '10_100b' | '100_500b' | '500b_plus';
  attention: AttentionKind;
  isMoe: boolean;
  contextBuckets: string[];
}

export interface DerivedRecord {
  kv_table: KvTableRow[];
  weight_bytes: { fp16: number; fp8: number; int4: number };
  kv_source: { fp16: string; fp8: string; int4: string };
}

export interface ModelEntry {
  model: Model;
  meta: ModelMeta;
  derived?: DerivedRecord;
}

interface DerivedFile {
  generated_at: string;
  models: Record<string, DerivedRecord>;
}

function paramsBucket(total: number): ModelMeta['paramsBucket'] {
  const B = 1_000_000_000;
  if (total < 10 * B) return 'lt_10b';
  if (total < 100 * B) return '10_100b';
  if (total < 500 * B) return '100_500b';
  return '500b_plus';
}

function contextBuckets(maxCtx: number): string[] {
  const out: string[] = [];
  if (maxCtx >= 32_000) out.push('32k');
  if (maxCtx >= 131_072) out.push('128k');
  if (maxCtx >= 1_000_000) out.push('1m');
  return out;
}

function deriveMeta(model: Model): ModelMeta {
  return {
    family: model.family,
    paramsBucket: paramsBucket(model.params.total),
    attention: model.architecture.attention,
    isMoe: model.architecture.type === 'moe',
    contextBuckets: contextBuckets(model.architecture.max_position_embeddings),
  };
}

let _modelsCache: ModelEntry[] | null = null;
let _gpusCache: GPU[] | null = null;

function readDerived(): DerivedFile | null {
  if (!existsSync(DERIVED_PATH)) return null;
  try {
    return JSON.parse(readFileSync(DERIVED_PATH, 'utf-8')) as DerivedFile;
  } catch {
    return null;
  }
}

export function loadAllModels(): ModelEntry[] {
  if (_modelsCache) return _modelsCache;
  const derivedFile = readDerived();
  const items = loadAllInDir<unknown>(MODELS_DIR);
  const out: ModelEntry[] = [];
  for (const item of items) {
    const parsed = ModelSchema.safeParse(item.data);
    if (!parsed.success) {
      throw new Error(
        `site-data: invalid model YAML at ${item.path}\n` +
          parsed.error.issues
            .map((i: { message: string; path: (string | number)[] }) => `  ${i.path.join('.')}: ${i.message}`)
            .join('\n'),
      );
    }
    const model = parsed.data;
    out.push({
      model,
      meta: deriveMeta(model),
      derived: derivedFile?.models[model.slug],
    });
  }
  out.sort((a, b) => a.model.slug.localeCompare(b.model.slug));
  _modelsCache = out;
  return out;
}

export function loadAllGpus(): GPU[] {
  if (_gpusCache) return _gpusCache;
  const items = loadAllInDir<unknown>(GPUS_DIR);
  const out: GPU[] = [];
  for (const item of items) {
    const parsed = GPUSchema.safeParse(item.data);
    if (!parsed.success) {
      throw new Error(
        `site-data: invalid GPU YAML at ${item.path}\n` +
          parsed.error.issues
            .map((i: { message: string; path: (string | number)[] }) => `  ${i.path.join('.')}: ${i.message}`)
            .join('\n'),
      );
    }
    out.push(parsed.data);
  }
  out.sort((a, b) => a.slug.localeCompare(b.slug));
  _gpusCache = out;
  return out;
}

export function getModelBySlug(slug: string): ModelEntry | undefined {
  return loadAllModels().find((e) => e.model.slug === slug);
}

export function getGpuBySlug(slug: string): GPU | undefined {
  return loadAllGpus().find((g) => g.slug === slug);
}

export function modelsForGpu(gpuSlug: string): ModelEntry[] {
  return loadAllModels().filter((e) =>
    e.model.deployment_recipes.some((r) => r.gpu === gpuSlug),
  );
}
