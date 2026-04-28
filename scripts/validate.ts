#!/usr/bin/env tsx
/**
 * 校验 data/models/ 与 data/gpus/ 下所有 YAML。
 * 退出码 0 = 全部通过；1 = 至少一个失败；2 = 系统错误。
 */
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { ModelSchema, GPUSchema } from '../src/lib/schema';
import { loadAllInDir } from '../src/lib/load';

const ROOT = resolve(import.meta.dirname, '..');
const MODELS_DIR = resolve(ROOT, 'data/models');
const GPUS_DIR = resolve(ROOT, 'data/gpus');

interface Issue {
  file: string;
  path: string;
  message: string;
}

function validateDir(dir: string, schema: typeof ModelSchema | typeof GPUSchema): Issue[] {
  if (!existsSync(dir)) {
    console.warn(`[warn] directory does not exist: ${dir}`);
    return [];
  }
  const items = loadAllInDir(dir);
  const issues: Issue[] = [];
  for (const item of items) {
    const result = schema.safeParse(item.data);
    if (!result.success) {
      for (const issue of result.error.issues) {
        issues.push({
          file: item.path,
          path: issue.path.join('.'),
          message: issue.message,
        });
      }
    }
  }
  return issues;
}

function validateUniqueSlugs(dir: string): Issue[] {
  if (!existsSync(dir)) return [];
  const items = loadAllInDir<{ slug?: string }>(dir);
  const seen = new Map<string, string>();
  const issues: Issue[] = [];
  for (const item of items) {
    const slug = item.data?.slug;
    if (typeof slug !== 'string') continue;
    if (seen.has(slug)) {
      issues.push({
        file: item.path,
        path: 'slug',
        message: `duplicate slug "${slug}" (also in ${seen.get(slug)})`,
      });
    } else {
      seen.set(slug, item.path);
    }
  }
  return issues;
}

function validateRecipeGpuRefs(modelsDir: string, gpusDir: string): Issue[] {
  if (!existsSync(modelsDir) || !existsSync(gpusDir)) return [];
  const gpus = loadAllInDir<{ slug: string }>(gpusDir);
  const knownGpuSlugs = new Set(gpus.map((g) => g.data.slug));
  const models = loadAllInDir<{
    slug: string;
    deployment_recipes?: Array<{ gpu: string }>;
  }>(modelsDir);
  const issues: Issue[] = [];
  for (const m of models) {
    const recipes = m.data.deployment_recipes ?? [];
    for (let i = 0; i < recipes.length; i++) {
      const gpuSlug = recipes[i]!.gpu;
      if (!knownGpuSlugs.has(gpuSlug)) {
        issues.push({
          file: m.path,
          path: `deployment_recipes[${i}].gpu`,
          message: `unknown GPU slug "${gpuSlug}" (not in data/gpus/)`,
        });
      }
    }
  }
  return issues;
}

function main() {
  const allIssues: Issue[] = [
    ...validateDir(MODELS_DIR, ModelSchema),
    ...validateDir(GPUS_DIR, GPUSchema),
    ...validateUniqueSlugs(MODELS_DIR),
    ...validateUniqueSlugs(GPUS_DIR),
    ...validateRecipeGpuRefs(MODELS_DIR, GPUS_DIR),
  ];
  if (allIssues.length === 0) {
    console.log('✓ All YAML files valid.');
    process.exit(0);
  }
  for (const issue of allIssues) {
    console.error(`✗ ${issue.file}\n   ${issue.path}: ${issue.message}`);
  }
  console.error(`\nFAILED: ${allIssues.length} issue(s).`);
  process.exit(1);
}

main();
