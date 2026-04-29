import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = resolve(ROOT, 'dist');

beforeAll(() => {
  execFileSync('pnpm', ['derived'], { cwd: ROOT, stdio: 'pipe' });
  execFileSync('pnpm', ['build'], { cwd: ROOT, stdio: 'pipe' });
}, 120_000);

describe('Astro build output', () => {
  it('produces index.html (root redirect)', () => {
    expect(existsSync(resolve(DIST, 'index.html'))).toBe(true);
  });

  it('produces /zh/ and /en/ index', () => {
    expect(existsSync(resolve(DIST, 'zh/index.html'))).toBe(true);
    expect(existsSync(resolve(DIST, 'en/index.html'))).toBe(true);
  });

  it('produces model detail pages for both seeded models', () => {
    expect(existsSync(resolve(DIST, 'zh/models/gemma-4-27b/index.html'))).toBe(true);
    expect(existsSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'))).toBe(true);
  });

  it('produces gpu pages', () => {
    expect(existsSync(resolve(DIST, 'zh/gpus/index.html'))).toBe(true);
    expect(existsSync(resolve(DIST, 'zh/gpus/h200-141gb/index.html'))).toBe(true);
  });

  it('produces about + compare', () => {
    expect(existsSync(resolve(DIST, 'zh/about/index.html'))).toBe(true);
    expect(existsSync(resolve(DIST, 'zh/compare/index.html'))).toBe(true);
  });

  it('home page contains site title', () => {
    const html = readFileSync(resolve(DIST, 'zh/index.html'), 'utf-8');
    expect(html).toContain('LLMdex');
    expect(html).toContain('DeepSeek V3.2');
    expect(html).toContain('Gemma 4 27B');
  });

  it('model detail page contains KV table heading', () => {
    const html = readFileSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'), 'utf-8');
    expect(html).toContain('KV Cache');
    expect(html).toMatch(/per token|每 token/);
  });

  it('home contains model cards with filter data attrs', () => {
    const html = readFileSync(resolve(DIST, 'zh/index.html'), 'utf-8');
    expect(html).toContain('data-card="model"');
    expect(html).toContain('data-family="deepseek"');
    expect(html).toContain('data-attention="mla"');
    expect(html).toContain('data-moe="true"');
  });
});

describe('M4 hydration markers', () => {
  it('model detail page has DeploymentExplorer island', () => {
    const html = readFileSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'), 'utf-8');
    expect(html).toMatch(/astro-island/);
  });

  it('compare page has ComparePanel island', () => {
    const html = readFileSync(resolve(DIST, 'zh/compare/index.html'), 'utf-8');
    expect(html).toMatch(/astro-island/);
  });

  it('detail page contains KV calc tab i18n strings', () => {
    const html = readFileSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'), 'utf-8');
    expect(html).toContain('KV 预算/卡');
  });

  it('detail page contains preset chip labels', () => {
    const html = readFileSync(resolve(DIST, 'zh/models/deepseek-v3.2/index.html'), 'utf-8');
    expect(html).toContain('Low Latency');
    expect(html).toContain('Balanced');
    expect(html).toContain('High Throughput');
  });
});
