import { describe, it, expect } from 'vitest';
import { loadAllModels, loadAllGpus, getModelBySlug, getGpuBySlug, type ModelEntry } from '../src/lib/site-data';
import type { GPU } from '../src/lib/schema';

describe('site-data loaders', () => {
  it('loadAllModels returns at least the 2 seeded models', () => {
    const items = loadAllModels();
    const slugs = items.map((e: ModelEntry) => e.model.slug).sort();
    expect(slugs).toContain('gemma-4-27b');
    expect(slugs).toContain('deepseek-v3.2');
  });

  it('loadAllGpus returns h200-141gb', () => {
    const gpus = loadAllGpus();
    expect(gpus.map((g: GPU) => g.slug)).toContain('h200-141gb');
  });

  it('getModelBySlug works', () => {
    const e = getModelBySlug('gemma-4-27b');
    expect(e).toBeDefined();
    expect(e!.model.family).toBe('gemma');
  });

  it('getGpuBySlug works', () => {
    expect(getGpuBySlug('h200-141gb')?.memory.capacity_gb).toBe(141);
  });

  it('returns undefined for unknown slug', () => {
    expect(getModelBySlug('nope')).toBeUndefined();
    expect(getGpuBySlug('nope')).toBeUndefined();
  });
});

describe('site-data meta buckets', () => {
  it('Gemma 4 27B → 10_100b params bucket', () => {
    const e = getModelBySlug('gemma-4-27b')!;
    expect(e.meta.paramsBucket).toBe('10_100b');
  });

  it('DeepSeek V3.2 671B → 500b_plus', () => {
    const e = getModelBySlug('deepseek-v3.2')!;
    expect(e.meta.paramsBucket).toBe('500b_plus');
  });

  it('isMoe true for DeepSeek, false for Gemma', () => {
    expect(getModelBySlug('deepseek-v3.2')!.meta.isMoe).toBe(true);
    expect(getModelBySlug('gemma-4-27b')!.meta.isMoe).toBe(false);
  });

  it('Gemma context_max=131072 buckets contains 32k and 128k', () => {
    const buckets = getModelBySlug('gemma-4-27b')!.meta.contextBuckets;
    expect(buckets).toContain('32k');
    expect(buckets).toContain('128k');
    expect(buckets).not.toContain('1m');
  });

  it('attention exposed in meta', () => {
    expect(getModelBySlug('gemma-4-27b')!.meta.attention).toBe('gqa');
    expect(getModelBySlug('deepseek-v3.2')!.meta.attention).toBe('mla');
  });
});

describe('site-data derived attachment', () => {
  it('attaches derived data when dist-data/derived.json exists', () => {
    const e = getModelBySlug('gemma-4-27b')!;
    if (e.derived) {
      expect(e.derived.kv_table[0]!.context_tokens).toBe('per_token');
    }
  });
});
