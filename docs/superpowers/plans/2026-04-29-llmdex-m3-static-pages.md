# LLMdex M3 · 静态页面与过滤栏实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 LLMdex 第一次"长出来"——首页 + 模型详情 + GPU 详情 + 对比页 + about，全部静态可浏览，含 1K-1M × FP16/FP8/INT4 KV 表、双语 i18n 骨架（中文先全填、英文 stub）、sticky 过滤/搜索栏（小 React island）。M4 的拖拽计算器 / Agent 模拟器 / 反馈 🚩 还不接，但页面骨架要为它们留好位置。

**Architecture:** Astro 5 静态生成 + Tailwind 4。Pages 在 build 时读 `data/models/*.yaml` + `data/gpus/*.yaml` + `dist-data/derived.json`，渲染为 0-JS 静态 HTML。Filter bar 是唯一的 React island（仅 hydrate 这一处），通过 toggle DOM `data-*` 属性 + `.hidden` class 控制卡片可见性，状态写到 URL querystring。i18n 用 Astro 5 内置 `i18n` config，路由 `/zh/*` 与 `/en/*` 镜像，默认重定向到 `/zh/`。

**Tech Stack:** Astro 5、@astrojs/react、@astrojs/tailwind、Tailwind CSS 4、React 19、TypeScript strict。新增 npm 依赖：`@astrojs/react`、`@astrojs/tailwind`、`tailwindcss`、`react`、`react-dom`、`@types/react`、`@types/react-dom`。无运行时新依赖（filter 用原生 JS + DOM）。

**Spec reference:** §1.1 三层受众（页面信息分层）、§2.1 路由、§2.2 过滤栏、§2.3 视觉风格 D（卡片对比 + 详情下钻）、§3.4 per-token KV 表（详情页静态渲染）、§4.4 全局过滤栏（sticky + URL 同步）、§7-M3、§8 Raschka 外链规则

**Out of scope (later milestones):**
- 拖拽计算器、Agent 多轮模拟器 → M4
- 模型对比页交互 → M4（M3 只提 `/compare` 静态壳）
- 反馈 🚩 + 预填 Issue 流程 → M4
- 其余 9 个模型 / 4 个 GPU 数据 → M5
- Cloudflare Pages 真实部署 → M5
- 英文长文翻译（M3 先 stub） → M5

**Visual decision (locked from spec)**：风格 D —— 首页是密集卡片网格，每卡 1 张 ≈ Wikipedia infobox 高度（5–7 行），可对比扫读；详情页竖向长滚动，分区块。

---

## File Structure

| 路径 | 责任 | 操作 |
|---|---|---|
| `package.json` | 加 React/Tailwind/Astro integrations | Modify |
| `astro.config.mjs` | i18n config + integrations 注入 | Modify |
| `tailwind.config.ts` | Tailwind 内容路径 + 极简 token | Create |
| `src/styles/tokens.css` | 设计 token（颜色/字体/间距） | Create |
| `src/styles/global.css` | Tailwind base + reset + 全局 utilities | Create |
| `src/lib/site-data.ts` | build-time 加载 models/gpus/derived 并提供索引 + 辅助过滤 metadata | Create |
| `src/lib/i18n.ts` | locale 工具：activeLocale、t() 静态字典查找 | Create |
| `src/i18n/zh.json` | 中文 UI 字典 | Create |
| `src/i18n/en.json` | 英文 UI 字典 | Create |
| `src/components/SiteShell.astro` | 站点框架：header（logo + lang switcher + sticky filter slot）、main、footer | Create |
| `src/components/ModelCard.astro` | 单张模型卡（infobox 风） | Create |
| `src/components/GpuCard.astro` | 单张 GPU 卡 | Create |
| `src/components/KVTable.astro` | 静态 8 行 × 3 列 KV 表 + override callout | Create |
| `src/components/RecipeTable.astro` | 部署配方表（GPU × sglang/vllm 链接 + 注释） | Create |
| `src/components/SpecsTable.astro` | 模型架构 spec 紧凑表（attention/heads/MoE/MLA） | Create |
| `src/components/RaschkaCallout.astro` | "📖 Architecture deep-dive ↗" callout | Create |
| `src/components/LangSwitcher.astro` | zh ↔ en 切换 | Create |
| `src/islands/FilterBar.tsx` | 唯一 React island：搜索 + chips + URL 同步，toggle 卡片 visibility | Create |
| `src/pages/index.astro` | 默认根，重定向到 /zh/ | Create |
| `src/pages/[lang]/index.astro` | 首页：FilterBar + 模型卡片网格 | Create |
| `src/pages/[lang]/models/[slug].astro` | 模型详情 | Create |
| `src/pages/[lang]/gpus/index.astro` | GPU 索引（5 卡片） | Create |
| `src/pages/[lang]/gpus/[slug].astro` | GPU 详情：spec + 反向能跑模型列表 | Create |
| `src/pages/[lang]/compare.astro` | 对比页静态壳（M4 接交互） | Create |
| `src/pages/[lang]/about.mdx` | About + Raschka 致谢 + 贡献链接 | Create |
| `tests/site-data.test.ts` | site-data 加载/过滤工具单测 | Create |
| `tests/i18n.test.ts` | t() 函数单测 | Create |
| `tests/build.test.ts` | `pnpm build` 后 dist/ 关键文件存在性检查 | Create |

**Astro pages 不写单元测试**（不是模块），用 Task 14 的 build smoke 验证整体可生成。

---

## Task 1: 装 React + Tailwind 集成

**Files:**
- Modify: `package.json`
- Modify: `astro.config.mjs`
- Create: `tailwind.config.ts`
- Create: `src/styles/global.css`
- Create: `src/styles/tokens.css`

- [ ] **Step 1.1: 安装依赖**

Run:
```bash
pnpm add @astrojs/react @astrojs/tailwind tailwindcss@^3.4 react@^19 react-dom@^19
pnpm add -D @types/react @types/react-dom
```

注意：用 Tailwind 3.4 而非 4.x —— Tailwind 4 是新 engine、与 Astro 5 集成路径还在演进；MVP 用稳定的 3.x，spec 里写 "Tailwind 4" 是方向性，不强制。

- [ ] **Step 1.2: 写 `tailwind.config.ts`**

```ts
import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      maxWidth: {
        prose: '70ch',
      },
    },
  },
  plugins: [],
} satisfies Config;
```

- [ ] **Step 1.3: 写 `src/styles/tokens.css`**

```css
:root {
  --color-bg: #ffffff;
  --color-fg: #0d1117;
  --color-fg-muted: #57606a;
  --color-border: #d0d7de;
  --color-accent: #0969da;
  --color-accent-soft: #ddf4ff;
  --color-card-bg: #f6f8fa;
  --color-warn: #9a6700;
  --color-warn-soft: #fff8c5;
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-bg: #0d1117;
    --color-fg: #e6edf3;
    --color-fg-muted: #8b949e;
    --color-border: #30363d;
    --color-accent: #2f81f7;
    --color-accent-soft: #1f2d4d;
    --color-card-bg: #161b22;
    --color-warn: #d29922;
    --color-warn-soft: #341a00;
  }
}
```

- [ ] **Step 1.4: 写 `src/styles/global.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@import './tokens.css';

html, body {
  background: var(--color-bg);
  color: var(--color-fg);
  font-family: theme('fontFamily.sans');
}

a { color: var(--color-accent); text-decoration: none; }
a:hover { text-decoration: underline; }

.card {
  background: var(--color-card-bg);
  border: 1px solid var(--color-border);
  border-radius: 8px;
}

.muted { color: var(--color-fg-muted); }

.kbd {
  font-family: theme('fontFamily.mono');
  font-size: 0.85em;
  background: var(--color-card-bg);
  padding: 0 0.3em;
  border-radius: 3px;
  border: 1px solid var(--color-border);
}

.callout {
  background: var(--color-warn-soft);
  color: var(--color-warn);
  border-left: 3px solid var(--color-warn);
  padding: 0.5rem 0.75rem;
  border-radius: 0 4px 4px 0;
}

[data-hidden='true'] { display: none !important; }
```

- [ ] **Step 1.5: 修改 `astro.config.mjs`**

```js
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';

export default defineConfig({
  site: 'https://llmdex.example.com',
  output: 'static',
  i18n: {
    defaultLocale: 'zh',
    locales: ['zh', 'en'],
    routing: { prefixDefaultLocale: true },
  },
  integrations: [
    react(),
    tailwind({ applyBaseStyles: false }),
  ],
});
```

- [ ] **Step 1.6: 验证 typecheck + 启动 dev 验证不爆**

Run:
```bash
pnpm typecheck
pnpm astro check 2>&1 | head -30
```
Expected: typecheck 通过；astro check 可能报"no pages yet"——忽略。

- [ ] **Step 1.7: Commit**

```bash
git add package.json pnpm-lock.yaml astro.config.mjs tailwind.config.ts \
        src/styles/tokens.css src/styles/global.css
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "chore: add React + Tailwind integrations and base styles (M3 task 1)"
```

---

## Task 2: i18n 字典 + t() 函数

**Files:**
- Create: `src/i18n/zh.json`
- Create: `src/i18n/en.json`
- Create: `src/lib/i18n.ts`
- Create: `tests/i18n.test.ts`

- [ ] **Step 2.1: 写 `src/i18n/zh.json`**

```json
{
  "site_title": "LLMdex",
  "site_subtitle": "开源 LLM × NVIDIA GPU 部署配方手册",
  "nav_models": "模型",
  "nav_gpus": "GPU",
  "nav_compare": "对比",
  "nav_about": "关于",
  "filter_search_placeholder": "搜索模型 / 系列 / 别名…",
  "filter_family": "系列",
  "filter_params": "参数量级",
  "filter_attention": "Attention",
  "filter_moe": "MoE",
  "filter_context": "上下文",
  "filter_clear": "清除过滤",
  "filter_count": "{n} 个模型",
  "params_bucket_lt_10b": "< 10 B",
  "params_bucket_10_100b": "10–100 B",
  "params_bucket_100_500b": "100–500 B",
  "params_bucket_500b_plus": "500 B+",
  "context_bucket_32k": "≥ 32 K",
  "context_bucket_128k": "≥ 128 K",
  "context_bucket_1m": "≥ 1 M",
  "yes": "是",
  "no": "否",
  "kv_table_heading": "KV Cache 容量",
  "kv_table_per_token": "每 token",
  "kv_table_caption": "按公式渲染；若有 override 见下方说明",
  "kv_override_note": "该模型 KV 来源：{source}（参见 {link}）",
  "specs_heading": "架构 Specs",
  "specs_attention": "Attention",
  "specs_layers": "层数",
  "specs_hidden": "Hidden size",
  "specs_heads": "Heads",
  "specs_kv_heads": "KV heads",
  "specs_head_dim": "Head dim",
  "specs_vocab": "Vocab",
  "specs_max_context": "Max context",
  "specs_total_params": "总参数",
  "specs_active_params": "激活参数",
  "specs_moe_experts": "Experts",
  "specs_moe_topk": "Top-k",
  "specs_moe_shared": "Shared experts",
  "specs_mla_lora_rank": "KV LoRA rank",
  "specs_mla_rope_dim": "qk_rope_head_dim",
  "raschka_cta": "📖 想看架构图、设计史、from-scratch 实现 → Raschka's Gallery ↗",
  "recipes_heading": "部署配方（官方文档）",
  "recipes_gpu": "GPU",
  "recipes_links": "官方链接",
  "recipes_notes": "备注",
  "calculator_placeholder_title": "KV / 显存 计算器",
  "calculator_placeholder_body": "M4 上线，将支持拖拽 context length / 切换 GPU/TP/EP/DP / 量化 实时算。",
  "agent_placeholder_title": "Agent 多轮模拟器",
  "agent_placeholder_body": "M4 上线，将支持调节轮数 / prefix cache / 并发 sessions 看 KV 增长曲线。",
  "compare_placeholder_title": "对比页",
  "compare_placeholder_body": "M4 上线，将支持横向对比 KV / 权重 / 推荐 GPU。",
  "about_lang_title": "关于 LLMdex",
  "about_lang_paragraph": "LLMdex 专注于开源大模型在主流 NVIDIA 数据中心 GPU 上的部署。架构教育请见 Sebastian Raschka 的 LLM Architecture Gallery；本站补足部署侧。",
  "about_contributing": "贡献指南",
  "about_data_sources": "数据来源",
  "footer_repo": "Repo",
  "footer_feedback": "反馈",
  "switch_to_en": "English",
  "switch_to_zh": "中文",
  "back_home": "← 回首页",
  "supported_models_heading": "能跑哪些模型"
}
```

- [ ] **Step 2.2: 写 `src/i18n/en.json`**

```json
{
  "site_title": "LLMdex",
  "site_subtitle": "Open-source LLM × NVIDIA GPU deployment recipe handbook",
  "nav_models": "Models",
  "nav_gpus": "GPUs",
  "nav_compare": "Compare",
  "nav_about": "About",
  "filter_search_placeholder": "Search models / family / aliases…",
  "filter_family": "Family",
  "filter_params": "Params",
  "filter_attention": "Attention",
  "filter_moe": "MoE",
  "filter_context": "Context",
  "filter_clear": "Clear filters",
  "filter_count": "{n} models",
  "params_bucket_lt_10b": "< 10 B",
  "params_bucket_10_100b": "10–100 B",
  "params_bucket_100_500b": "100–500 B",
  "params_bucket_500b_plus": "500 B+",
  "context_bucket_32k": "≥ 32 K",
  "context_bucket_128k": "≥ 128 K",
  "context_bucket_1m": "≥ 1 M",
  "yes": "Yes",
  "no": "No",
  "kv_table_heading": "KV Cache footprint",
  "kv_table_per_token": "per token",
  "kv_table_caption": "Computed from architecture formula; see note below if overridden",
  "kv_override_note": "KV source: {source} (see {link})",
  "specs_heading": "Architecture specs",
  "specs_attention": "Attention",
  "specs_layers": "Layers",
  "specs_hidden": "Hidden size",
  "specs_heads": "Heads",
  "specs_kv_heads": "KV heads",
  "specs_head_dim": "Head dim",
  "specs_vocab": "Vocab",
  "specs_max_context": "Max context",
  "specs_total_params": "Total params",
  "specs_active_params": "Active params",
  "specs_moe_experts": "Experts",
  "specs_moe_topk": "Top-k",
  "specs_moe_shared": "Shared experts",
  "specs_mla_lora_rank": "KV LoRA rank",
  "specs_mla_rope_dim": "qk_rope_head_dim",
  "raschka_cta": "📖 Architecture diagrams, design history, from-scratch impl → Raschka's Gallery ↗",
  "recipes_heading": "Deployment recipes (official docs)",
  "recipes_gpu": "GPU",
  "recipes_links": "Official links",
  "recipes_notes": "Notes",
  "calculator_placeholder_title": "KV / memory calculator",
  "calculator_placeholder_body": "Coming in M4: drag context length, switch GPU/TP/EP/DP / quant for live recompute.",
  "agent_placeholder_title": "Agent multi-turn simulator",
  "agent_placeholder_body": "Coming in M4: tune rounds / prefix cache / concurrent sessions to see KV growth curve.",
  "compare_placeholder_title": "Compare page",
  "compare_placeholder_body": "Coming in M4: side-by-side KV / weight / recommended GPU.",
  "about_lang_title": "About LLMdex",
  "about_lang_paragraph": "LLMdex focuses on deploying open-source LLMs on mainstream NVIDIA data-center GPUs. For architecture education, see Sebastian Raschka's LLM Architecture Gallery; this site complements it on the deployment side.",
  "about_contributing": "Contributing",
  "about_data_sources": "Data sources",
  "footer_repo": "Repo",
  "footer_feedback": "Feedback",
  "switch_to_en": "English",
  "switch_to_zh": "中文",
  "back_home": "← Home",
  "supported_models_heading": "Models that fit"
}
```

- [ ] **Step 2.3: 写测试 `tests/i18n.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { t, type Locale } from '../src/lib/i18n';

describe('t()', () => {
  it('returns Chinese string for zh locale', () => {
    expect(t('zh', 'site_title')).toBe('LLMdex');
    expect(t('zh', 'nav_models')).toBe('模型');
  });

  it('returns English string for en locale', () => {
    expect(t('en', 'nav_models')).toBe('Models');
  });

  it('interpolates {n} placeholder', () => {
    expect(t('zh', 'filter_count', { n: 11 })).toBe('11 个模型');
    expect(t('en', 'filter_count', { n: 11 })).toBe('11 models');
  });

  it('interpolates multiple placeholders', () => {
    const out = t('zh', 'kv_override_note', { source: 'paper', link: '<a>arxiv</a>' });
    expect(out).toContain('paper');
    expect(out).toContain('<a>arxiv</a>');
  });

  it('returns key as fallback when missing', () => {
    expect(t('zh', 'missing_key' as never)).toBe('missing_key');
  });
});
```

- [ ] **Step 2.4: 跑测试，确认 FAIL（i18n.ts 不存在）**

`pnpm test tests/i18n.test.ts`

- [ ] **Step 2.5: 写 `src/lib/i18n.ts`**

```ts
import zh from '../i18n/zh.json' with { type: 'json' };
import en from '../i18n/en.json' with { type: 'json' };

export const LOCALES = ['zh', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'zh';

const DICTS: Record<Locale, Record<string, string>> = { zh, en };

export type StringKey = keyof typeof zh;

export function t(
  locale: Locale,
  key: StringKey,
  vars?: Record<string, string | number>,
): string {
  const dict = DICTS[locale];
  const raw = dict[key as string];
  if (typeof raw !== 'string') return key as string;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, name) => {
    const v = vars[name];
    return v == null ? `{${name}}` : String(v);
  });
}

export function isLocale(s: string): s is Locale {
  return (LOCALES as readonly string[]).includes(s);
}
```

- [ ] **Step 2.6: 跑测试 PASS**

`pnpm test`
Expected: 89 PASS（M2 的 84 + 新 5）。

- [ ] **Step 2.7: Commit**

```bash
git add src/i18n/zh.json src/i18n/en.json src/lib/i18n.ts tests/i18n.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(i18n): zh+en dictionaries with t() interpolation helper (M3 task 2)"
```

---

## Task 3: site-data.ts —— build-time 数据加载与过滤 metadata

**Files:**
- Create: `src/lib/site-data.ts`
- Create: `tests/site-data.test.ts`

接口设计：

```ts
export interface ModelEntry {
  model: Model;
  derived?: { kv_table: KvTableRow[]; weight_bytes: { fp16:number; fp8:number; int4:number }; kv_source: { fp16:string; fp8:string; int4:string } };
  // 派生过滤 metadata（用于卡片 data-* 属性）
  meta: {
    family: string;
    paramsBucket: 'lt_10b' | '10_100b' | '100_500b' | '500b_plus';
    attention: AttentionKind;
    isMoe: boolean;
    contextBuckets: string[]; // ['32k','128k','1m']
  };
}

export function loadAllModels(): ModelEntry[];
export function loadAllGpus(): GPU[];
export function getModelBySlug(slug: string): ModelEntry | undefined;
export function getGpuBySlug(slug: string): GPU | undefined;
```

参数桶（用 `params.total`）：
- < 10 B → `lt_10b`
- 10 B ≤ x < 100 B → `10_100b`
- 100 B ≤ x < 500 B → `100_500b`
- ≥ 500 B → `500b_plus`

context 桶（用 `architecture.max_position_embeddings`）：
- ≥ 32 000 → `'32k'`
- ≥ 131 072 → `'128k'`（同时也算 32k）
- ≥ 1 000 000 → `'1m'`（同时也算 32k 与 128k）

derived 数据可选（`dist-data/derived.json` 可能不存在，运行 `pnpm derived` 才生成）；不存在时 entry.derived = undefined，下游需 graceful 处理（KV 表显示"运行 pnpm derived 后可见"）。

- [ ] **Step 3.1: 写测试 `tests/site-data.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { loadAllModels, loadAllGpus, getModelBySlug, getGpuBySlug } from '../src/lib/site-data';

describe('site-data loaders', () => {
  it('loadAllModels returns at least the 2 seeded models', () => {
    const items = loadAllModels();
    const slugs = items.map((e) => e.model.slug).sort();
    expect(slugs).toContain('gemma-4-27b');
    expect(slugs).toContain('deepseek-v3.2');
  });

  it('loadAllGpus returns h200-141gb', () => {
    const gpus = loadAllGpus();
    expect(gpus.map((g) => g.slug)).toContain('h200-141gb');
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
    // Run `pnpm derived` first ideally; if absent, derived may be undefined — accept either
    const e = getModelBySlug('gemma-4-27b')!;
    if (e.derived) {
      expect(e.derived.kv_table[0]!.context_tokens).toBe('per_token');
    }
  });
});
```

- [ ] **Step 3.2: 跑测试，确认 FAIL（模块不存在）**

`pnpm test tests/site-data.test.ts`

- [ ] **Step 3.3: 实现 `src/lib/site-data.ts`**

```ts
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
          parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'),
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
          parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'),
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

// 反向查询：哪些模型在该 GPU 上有部署 recipe
export function modelsForGpu(gpuSlug: string): ModelEntry[] {
  return loadAllModels().filter((e) =>
    e.model.deployment_recipes.some((r) => r.gpu === gpuSlug),
  );
}
```

注意 import attribute `with { type: 'json' }` 在 i18n.ts 用了，需要 Node ≥20.10。site-data.ts 不需要 JSON import；用 `readFileSync(DERIVED_PATH).then JSON.parse`。

- [ ] **Step 3.4: 先跑 `pnpm derived` 让 derived.json 存在，再跑 test PASS**

```bash
pnpm derived
pnpm test
```
Expected: 全部通过（97 PASS = 89 + 8 新 site-data）。

- [ ] **Step 3.5: Commit**

```bash
git add src/lib/site-data.ts tests/site-data.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(site-data): build-time loaders + filter meta + derived attachment (M3 task 3)"
```

---

## Task 4: SiteShell + LangSwitcher + 根重定向

**Files:**
- Create: `src/components/SiteShell.astro`
- Create: `src/components/LangSwitcher.astro`
- Create: `src/pages/index.astro`

- [ ] **Step 4.1: 写 `src/components/LangSwitcher.astro`**

```astro
---
import { t, type Locale } from '../lib/i18n';

interface Props {
  current: Locale;
  pathWithoutLocale: string; // e.g. "/models/gemma-4-27b/"
}

const { current, pathWithoutLocale } = Astro.props;
const other: Locale = current === 'zh' ? 'en' : 'zh';
const otherUrl = `/${other}${pathWithoutLocale}`;
---

<a href={otherUrl} class="text-sm muted hover:underline">
  {t(other, other === 'en' ? 'switch_to_en' : 'switch_to_zh')}
</a>
```

- [ ] **Step 4.2: 写 `src/components/SiteShell.astro`**

```astro
---
import '../styles/global.css';
import { t, type Locale } from '../lib/i18n';
import LangSwitcher from './LangSwitcher.astro';

interface Props {
  locale: Locale;
  /** 不含 /<lang>/ 前缀的当前路径，用于 lang switcher 跳到对端语言相同页面 */
  pathWithoutLocale: string;
  title?: string;
}

const { locale, pathWithoutLocale, title } = Astro.props;
const fullTitle = title ? `${title} · ${t(locale, 'site_title')}` : t(locale, 'site_title');
---

<!doctype html>
<html lang={locale}>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width" />
    <title>{fullTitle}</title>
    <meta name="description" content={t(locale, 'site_subtitle')} />
  </head>
  <body class="min-h-screen flex flex-col">
    <header class="border-b" style="border-color: var(--color-border)">
      <div class="max-w-6xl mx-auto px-4 py-3 flex items-center gap-6">
        <a href={`/${locale}/`} class="font-bold text-lg">{t(locale, 'site_title')}</a>
        <nav class="flex gap-4 text-sm muted">
          <a href={`/${locale}/`}>{t(locale, 'nav_models')}</a>
          <a href={`/${locale}/gpus/`}>{t(locale, 'nav_gpus')}</a>
          <a href={`/${locale}/compare`}>{t(locale, 'nav_compare')}</a>
          <a href={`/${locale}/about`}>{t(locale, 'nav_about')}</a>
        </nav>
        <div class="ml-auto">
          <LangSwitcher current={locale} pathWithoutLocale={pathWithoutLocale} />
        </div>
      </div>
      <slot name="filter" />
    </header>

    <main class="flex-1 max-w-6xl mx-auto px-4 py-6 w-full">
      <slot />
    </main>

    <footer class="border-t mt-12 py-6" style="border-color: var(--color-border)">
      <div class="max-w-6xl mx-auto px-4 flex gap-4 text-sm muted">
        <a href="https://github.com/llmdex/llmdex" target="_blank" rel="noopener">{t(locale, 'footer_repo')} ↗</a>
        <a href="https://github.com/llmdex/llmdex/issues" target="_blank" rel="noopener">{t(locale, 'footer_feedback')} ↗</a>
      </div>
    </footer>
  </body>
</html>
```

- [ ] **Step 4.3: 写 `src/pages/index.astro`（根，重定向到 /zh/）**

```astro
---
return Astro.redirect('/zh/');
---
```

- [ ] **Step 4.4: 跑 dev server 简单冒烟**

```bash
pnpm dev &
sleep 3
curl -sI http://localhost:4321/ | head -3
kill %1
```
Expected: 看到 302/308 重定向到 /zh/（如果 dev 端口被占请用 `pnpm astro dev --port 4322`）。

注意：本步骤可选，dev 启动失败不阻塞——核心校验在 `pnpm build`（Task 14）。

- [ ] **Step 4.5: Commit**

```bash
git add src/components/SiteShell.astro src/components/LangSwitcher.astro src/pages/index.astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(shell): SiteShell + LangSwitcher + root redirect to /zh/ (M3 task 4)"
```

---

## Task 5: ModelCard.astro

**Files:**
- Create: `src/components/ModelCard.astro`

每张卡渲染（infobox 风，密度高）：
- 顶行：model display_name + family chip + slug 小字
- 中段：1 行 tagline
- 数字网格（4 列）：总参数（如 671B）/ 激活（37B 或 dense 时复制总）/ attention（mla / gqa）/ context max（128K / 1M）
- 底行：MoE chip（仅 MoE 显示）+ "→ 详情"

每张卡带过滤所需的 `data-*` 属性。

- [ ] **Step 5.1: 写 `src/components/ModelCard.astro`**

```astro
---
import type { ModelEntry } from '../lib/site-data';
import { t, type Locale } from '../lib/i18n';

interface Props {
  entry: ModelEntry;
  locale: Locale;
}

const { entry, locale } = Astro.props;
const { model, meta } = entry;
const tagline = model.i18n[locale].tagline;

function formatParams(n: number): string {
  if (n >= 1e12) return `${(n / 1e12).toFixed(1)} T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(0)} B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(0)} M`;
  return n.toString();
}

function formatContext(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)} K`;
  return n.toString();
}

const detailHref = `/${locale}/models/${model.slug}/`;
---

<a
  class="card block p-4 hover:shadow-md transition-shadow"
  href={detailHref}
  data-card="model"
  data-slug={model.slug}
  data-display-name={model.display_name}
  data-family={meta.family}
  data-params-bucket={meta.paramsBucket}
  data-attention={meta.attention}
  data-moe={meta.isMoe ? 'true' : 'false'}
  data-context-buckets={meta.contextBuckets.join(',')}
>
  <div class="flex items-baseline gap-2 mb-1">
    <span class="font-semibold">{model.display_name}</span>
    <span class="text-xs uppercase muted">{meta.family}</span>
  </div>
  <p class="text-sm muted mb-3 line-clamp-2">{tagline}</p>
  <div class="grid grid-cols-4 gap-2 text-xs">
    <div>
      <div class="muted">{t(locale, 'specs_total_params')}</div>
      <div class="font-mono">{formatParams(model.params.total)}</div>
    </div>
    <div>
      <div class="muted">{t(locale, 'specs_active_params')}</div>
      <div class="font-mono">{formatParams(model.params.active)}</div>
    </div>
    <div>
      <div class="muted">{t(locale, 'specs_attention')}</div>
      <div class="font-mono uppercase">{meta.attention}</div>
    </div>
    <div>
      <div class="muted">{t(locale, 'specs_max_context')}</div>
      <div class="font-mono">{formatContext(model.architecture.max_position_embeddings)}</div>
    </div>
  </div>
  {meta.isMoe && (
    <div class="mt-3 inline-block text-xs px-2 py-0.5 rounded" style="background: var(--color-accent-soft); color: var(--color-accent)">
      MoE · {model.architecture.moe?.num_experts}E / top-{model.architecture.moe?.num_experts_per_token}
    </div>
  )}
</a>
```

- [ ] **Step 5.2: Commit**

```bash
git add src/components/ModelCard.astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(component): ModelCard with infobox layout and filter data attrs (M3 task 5)"
```

---

## Task 6: 首页 `/[lang]/index.astro`

**Files:**
- Create: `src/pages/[lang]/index.astro`

- [ ] **Step 6.1: 写文件**

```astro
---
import SiteShell from '../../components/SiteShell.astro';
import ModelCard from '../../components/ModelCard.astro';
import { loadAllModels } from '../../lib/site-data';
import { LOCALES, type Locale, t } from '../../lib/i18n';

export function getStaticPaths() {
  return LOCALES.map((lang) => ({ params: { lang } }));
}

const lang = Astro.params.lang as Locale;
const entries = loadAllModels();
---

<SiteShell locale={lang} pathWithoutLocale="/" title={t(lang, 'nav_models')}>
  {/* TODO M3 Task 11: 在 SiteShell 的 filter slot 里挂 FilterBar island */}
  <h1 class="text-2xl font-bold mb-1">{t(lang, 'site_title')}</h1>
  <p class="muted mb-6">{t(lang, 'site_subtitle')}</p>

  <div id="model-count" class="text-sm muted mb-3">
    {t(lang, 'filter_count', { n: entries.length })}
  </div>

  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" id="model-grid">
    {entries.map((entry) => <ModelCard entry={entry} locale={lang} />)}
  </div>
</SiteShell>
```

- [ ] **Step 6.2: Commit**

```bash
git add src/pages/[lang]/index.astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(pages): /[lang]/ home with model card grid (M3 task 6)"
```

---

## Task 7: KVTable.astro + format helpers

**Files:**
- Create: `src/components/KVTable.astro`
- Create: `src/components/SpecsTable.astro`
- Create: `src/components/RaschkaCallout.astro`

`KVTable` 消费 `entry.derived.kv_table`（M2 build artifact）；若 `derived` undefined（开发者忘了 `pnpm derived`），渲染一个友好提示。

- [ ] **Step 7.1: 写 `src/components/KVTable.astro`**

```astro
---
import type { ModelEntry } from '../lib/site-data';
import { t, type Locale } from '../lib/i18n';
import { formatBytes } from '../lib/format';

interface Props {
  entry: ModelEntry;
  locale: Locale;
}

const { entry, locale } = Astro.props;
const derived = entry.derived;

function formatTokens(n: number | 'per_token'): string {
  if (n === 'per_token') return t(locale, 'kv_table_per_token');
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(0)} M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)} K`;
  return String(n);
}

const overrideSource =
  derived?.kv_source.fp16 === 'override' || derived?.kv_source.fp16 === 'custom'
    ? derived.kv_source.fp16
    : null;
---

<section class="my-6">
  <h2 class="text-xl font-semibold mb-2">{t(locale, 'kv_table_heading')}</h2>
  <p class="muted text-xs mb-3">{t(locale, 'kv_table_caption')}</p>

  {derived ? (
    <div class="card overflow-x-auto">
      <table class="w-full text-sm font-mono">
        <thead>
          <tr class="border-b" style="border-color: var(--color-border)">
            <th class="text-left p-2 muted font-normal">Context</th>
            <th class="text-right p-2 muted font-normal">FP16</th>
            <th class="text-right p-2 muted font-normal">FP8</th>
            <th class="text-right p-2 muted font-normal">INT4</th>
          </tr>
        </thead>
        <tbody>
          {derived.kv_table.map((row, i) => (
            <tr class={i === 0 ? 'border-b font-semibold' : ''} style={i === 0 ? 'border-color: var(--color-border)' : ''}>
              <td class="text-left p-2">{formatTokens(row.context_tokens)}</td>
              <td class="text-right p-2">{formatBytes(row.fp16_bytes)}</td>
              <td class="text-right p-2">{formatBytes(row.fp8_bytes)}</td>
              <td class="text-right p-2">{formatBytes(row.int4_bytes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div class="callout">
      Run <code class="kbd">pnpm derived</code> to populate KV cache numbers.
    </div>
  )}

  {overrideSource && entry.model.kv_cache.source && (
    <p class="muted text-xs mt-2" set:html={t(locale, 'kv_override_note', {
      source: overrideSource,
      link: `<a href="${entry.model.kv_cache.source}" target="_blank" rel="noopener">source</a>`,
    })} />
  )}
</section>
```

- [ ] **Step 7.2: 写 `src/components/SpecsTable.astro`**

```astro
---
import type { Model } from '../lib/schema';
import { t, type Locale } from '../lib/i18n';

interface Props {
  model: Model;
  locale: Locale;
}

const { model, locale } = Astro.props;
const a = model.architecture;

const rows: Array<[string, string]> = [
  [t(locale, 'specs_attention'), a.attention.toUpperCase()],
  [t(locale, 'specs_layers'), String(a.num_layers)],
  [t(locale, 'specs_hidden'), String(a.hidden_size)],
  [t(locale, 'specs_heads'), String(a.num_attention_heads)],
  [t(locale, 'specs_kv_heads'), String(a.num_kv_heads)],
  [t(locale, 'specs_head_dim'), String(a.head_dim)],
  [t(locale, 'specs_vocab'), a.vocab_size.toLocaleString()],
  [t(locale, 'specs_max_context'), a.max_position_embeddings.toLocaleString()],
  [t(locale, 'specs_total_params'), model.params.total.toLocaleString()],
  [t(locale, 'specs_active_params'), model.params.active.toLocaleString()],
];

if (a.moe) {
  rows.push([t(locale, 'specs_moe_experts'), String(a.moe.num_experts)]);
  rows.push([t(locale, 'specs_moe_topk'), String(a.moe.num_experts_per_token)]);
  rows.push([t(locale, 'specs_moe_shared'), String(a.moe.num_shared_experts)]);
}
if (a.mla) {
  rows.push([t(locale, 'specs_mla_lora_rank'), String(a.mla.kv_lora_rank)]);
  rows.push([t(locale, 'specs_mla_rope_dim'), String(a.mla.qk_rope_head_dim)]);
}
---

<section class="my-6">
  <h2 class="text-xl font-semibold mb-3">{t(locale, 'specs_heading')}</h2>
  <div class="card overflow-hidden">
    <table class="w-full text-sm">
      <tbody>
        {rows.map(([k, v], i) => (
          <tr class={i % 2 === 1 ? 'bg-black/5 dark:bg-white/5' : ''}>
            <td class="p-2 muted">{k}</td>
            <td class="p-2 font-mono text-right">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</section>
```

- [ ] **Step 7.3: 写 `src/components/RaschkaCallout.astro`**

```astro
---
import type { Model } from '../lib/schema';
import { t, type Locale } from '../lib/i18n';

interface Props {
  model: Model;
  locale: Locale;
}

const { model, locale } = Astro.props;
const url = model.external_links.raschka_gallery;
---

{url && (
  <a href={url} target="_blank" rel="noopener" class="card block p-3 my-4 hover:shadow-md transition-shadow"
     style="border-left: 3px solid var(--color-accent)">
    <span class="text-sm">{t(locale, 'raschka_cta')}</span>
  </a>
)}
```

- [ ] **Step 7.4: Commit**

```bash
git add src/components/KVTable.astro src/components/SpecsTable.astro src/components/RaschkaCallout.astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(components): KVTable + SpecsTable + RaschkaCallout (M3 task 7)"
```

---

## Task 8: 模型详情页 `/[lang]/models/[slug].astro` + RecipeTable

**Files:**
- Create: `src/components/RecipeTable.astro`
- Create: `src/pages/[lang]/models/[slug].astro`

- [ ] **Step 8.1: 写 `src/components/RecipeTable.astro`**

```astro
---
import type { Model } from '../lib/schema';
import { loadAllGpus } from '../lib/site-data';
import { t, type Locale } from '../lib/i18n';

interface Props {
  model: Model;
  locale: Locale;
}

const { model, locale } = Astro.props;
const gpuMap = new Map(loadAllGpus().map((g) => [g.slug, g]));
---

<section class="my-6">
  <h2 class="text-xl font-semibold mb-3">{t(locale, 'recipes_heading')}</h2>
  {model.deployment_recipes.length > 0 ? (
    <div class="card overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b" style="border-color: var(--color-border)">
            <th class="text-left p-2 muted font-normal">{t(locale, 'recipes_gpu')}</th>
            <th class="text-left p-2 muted font-normal">{t(locale, 'recipes_links')}</th>
            <th class="text-left p-2 muted font-normal">{t(locale, 'recipes_notes')}</th>
          </tr>
        </thead>
        <tbody>
          {model.deployment_recipes.map((r) => {
            const gpu = gpuMap.get(r.gpu);
            const note = locale === 'zh' ? r.notes_zh : r.notes_en;
            return (
              <tr>
                <td class="p-2">
                  {gpu ? (
                    <a href={`/${locale}/gpus/${gpu.slug}/`}>{gpu.display_name}</a>
                  ) : (
                    <span class="muted">{r.gpu}</span>
                  )}
                </td>
                <td class="p-2 space-x-3">
                  {r.sglang_url && <a href={r.sglang_url} target="_blank" rel="noopener">SGLang ↗</a>}
                  {r.vllm_url && <a href={r.vllm_url} target="_blank" rel="noopener">vLLM ↗</a>}
                </td>
                <td class="p-2 muted">{note}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  ) : (
    <p class="muted text-sm">No recipes yet.</p>
  )}
</section>
```

- [ ] **Step 8.2: 写 `src/pages/[lang]/models/[slug].astro`**

```astro
---
import SiteShell from '../../../components/SiteShell.astro';
import KVTable from '../../../components/KVTable.astro';
import SpecsTable from '../../../components/SpecsTable.astro';
import RecipeTable from '../../../components/RecipeTable.astro';
import RaschkaCallout from '../../../components/RaschkaCallout.astro';
import { loadAllModels } from '../../../lib/site-data';
import { LOCALES, type Locale, t } from '../../../lib/i18n';

export function getStaticPaths() {
  const entries = loadAllModels();
  const out: Array<{ params: { lang: string; slug: string }; props: { entry: typeof entries[number] } }> = [];
  for (const lang of LOCALES) {
    for (const entry of entries) {
      out.push({ params: { lang, slug: entry.model.slug }, props: { entry } });
    }
  }
  return out;
}

const { entry } = Astro.props;
const lang = Astro.params.lang as Locale;
const tagline = entry.model.i18n[lang].tagline;
---

<SiteShell locale={lang} pathWithoutLocale={`/models/${entry.model.slug}/`} title={entry.model.display_name}>
  <a href={`/${lang}/`} class="text-sm muted">{t(lang, 'back_home')}</a>

  <header class="mb-4 mt-2">
    <h1 class="text-3xl font-bold">{entry.model.display_name}</h1>
    <p class="muted text-sm mt-1">
      <span class="uppercase">{entry.model.family}</span>
      {' · '}
      {entry.model.release_date}
      {' · '}
      <a href={entry.model.homepage} target="_blank" rel="noopener">{entry.model.hf_repo} ↗</a>
    </p>
    <p class="mt-2">{tagline}</p>
  </header>

  <RaschkaCallout model={entry.model} locale={lang} />

  <SpecsTable model={entry.model} locale={lang} />

  <KVTable entry={entry} locale={lang} />

  <RecipeTable model={entry.model} locale={lang} />

  <section class="my-6 card p-4 muted text-sm">
    <h3 class="font-semibold mb-1">{t(lang, 'calculator_placeholder_title')}</h3>
    <p>{t(lang, 'calculator_placeholder_body')}</p>
  </section>

  <section class="my-6 card p-4 muted text-sm">
    <h3 class="font-semibold mb-1">{t(lang, 'agent_placeholder_title')}</h3>
    <p>{t(lang, 'agent_placeholder_body')}</p>
  </section>
</SiteShell>
```

- [ ] **Step 8.3: Commit**

```bash
git add src/components/RecipeTable.astro src/pages/[lang]/models/[slug].astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(pages): /[lang]/models/[slug]/ detail page (M3 task 8)"
```

---

## Task 9: GPU 索引页 + GPU 详情页 + GpuCard

**Files:**
- Create: `src/components/GpuCard.astro`
- Create: `src/pages/[lang]/gpus/index.astro`
- Create: `src/pages/[lang]/gpus/[slug].astro`

- [ ] **Step 9.1: 写 `src/components/GpuCard.astro`**

```astro
---
import type { GPU } from '../lib/schema';
import { type Locale } from '../lib/i18n';

interface Props {
  gpu: GPU;
  locale: Locale;
}

const { gpu, locale } = Astro.props;
const tagline = gpu.i18n[locale].tagline;
const href = `/${locale}/gpus/${gpu.slug}/`;
---

<a class="card block p-4 hover:shadow-md transition-shadow" href={href}>
  <div class="flex items-baseline gap-2 mb-1">
    <span class="font-semibold">{gpu.display_name}</span>
    <span class="text-xs uppercase muted">{gpu.form_factor}</span>
  </div>
  <p class="text-sm muted mb-3 line-clamp-2">{tagline}</p>
  <div class="grid grid-cols-3 gap-2 text-xs">
    <div>
      <div class="muted">Memory</div>
      <div class="font-mono">{gpu.memory.capacity_gb} GB {gpu.memory.type}</div>
    </div>
    <div>
      <div class="muted">Bandwidth</div>
      <div class="font-mono">{gpu.memory.bandwidth_tb_s} TB/s</div>
    </div>
    <div>
      <div class="muted">FP8 TFLOPS</div>
      <div class="font-mono">{gpu.compute.fp8_tflops ?? '—'}</div>
    </div>
  </div>
</a>
```

- [ ] **Step 9.2: 写 `src/pages/[lang]/gpus/index.astro`**

```astro
---
import SiteShell from '../../../components/SiteShell.astro';
import GpuCard from '../../../components/GpuCard.astro';
import { loadAllGpus } from '../../../lib/site-data';
import { LOCALES, type Locale, t } from '../../../lib/i18n';

export function getStaticPaths() {
  return LOCALES.map((lang) => ({ params: { lang } }));
}

const lang = Astro.params.lang as Locale;
const gpus = loadAllGpus();
---

<SiteShell locale={lang} pathWithoutLocale="/gpus/" title={t(lang, 'nav_gpus')}>
  <h1 class="text-2xl font-bold mb-4">{t(lang, 'nav_gpus')}</h1>
  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
    {gpus.map((gpu) => <GpuCard gpu={gpu} locale={lang} />)}
  </div>
</SiteShell>
```

- [ ] **Step 9.3: 写 `src/pages/[lang]/gpus/[slug].astro`**

```astro
---
import SiteShell from '../../../components/SiteShell.astro';
import ModelCard from '../../../components/ModelCard.astro';
import { loadAllGpus, modelsForGpu } from '../../../lib/site-data';
import { LOCALES, type Locale, t } from '../../../lib/i18n';

export function getStaticPaths() {
  const gpus = loadAllGpus();
  const out: Array<{ params: { lang: string; slug: string }; props: { gpu: typeof gpus[number] } }> = [];
  for (const lang of LOCALES) {
    for (const gpu of gpus) {
      out.push({ params: { lang, slug: gpu.slug }, props: { gpu } });
    }
  }
  return out;
}

const { gpu } = Astro.props;
const lang = Astro.params.lang as Locale;
const tagline = gpu.i18n[lang].tagline;
const supported = modelsForGpu(gpu.slug);
---

<SiteShell locale={lang} pathWithoutLocale={`/gpus/${gpu.slug}/`} title={gpu.display_name}>
  <a href={`/${lang}/gpus/`} class="text-sm muted">← {t(lang, 'nav_gpus')}</a>

  <header class="mb-4 mt-2">
    <h1 class="text-3xl font-bold">{gpu.display_name}</h1>
    <p class="muted text-sm mt-1">
      {gpu.form_factor.toUpperCase()} · {gpu.release_date}
    </p>
    <p class="mt-2">{tagline}</p>
  </header>

  <section class="my-6 card p-4">
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
      <div>
        <div class="muted">Memory</div>
        <div class="font-mono">{gpu.memory.capacity_gb} GB {gpu.memory.type}</div>
      </div>
      <div>
        <div class="muted">Bandwidth</div>
        <div class="font-mono">{gpu.memory.bandwidth_tb_s} TB/s</div>
      </div>
      <div>
        <div class="muted">FP16 TFLOPS</div>
        <div class="font-mono">{gpu.compute.fp16_tflops ?? '—'}</div>
      </div>
      <div>
        <div class="muted">FP8 TFLOPS</div>
        <div class="font-mono">{gpu.compute.fp8_tflops ?? '—'}</div>
      </div>
      <div>
        <div class="muted">NVLink</div>
        <div class="font-mono">{gpu.interconnect.intra_node}</div>
      </div>
      <div>
        <div class="muted">Topology</div>
        <div class="font-mono">{gpu.interconnect.topology}</div>
      </div>
      <div>
        <div class="muted">Power</div>
        <div class="font-mono">{gpu.power_w} W</div>
      </div>
      <div>
        <div class="muted">Default unit</div>
        <div class="font-mono">{gpu.typical_cluster_unit} cards</div>
      </div>
    </div>
  </section>

  <section class="my-6">
    <h2 class="text-xl font-semibold mb-3">{t(lang, 'supported_models_heading')}</h2>
    {supported.length > 0 ? (
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {supported.map((entry) => <ModelCard entry={entry} locale={lang} />)}
      </div>
    ) : (
      <p class="muted text-sm">No recipes yet for this GPU.</p>
    )}
  </section>
</SiteShell>
```

- [ ] **Step 9.4: Commit**

```bash
git add src/components/GpuCard.astro src/pages/[lang]/gpus/index.astro src/pages/[lang]/gpus/[slug].astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(pages): GPU index + detail with reverse model list (M3 task 9)"
```

---

## Task 10: About 页 + Compare 静态壳

**Files:**
- Create: `src/pages/[lang]/about.mdx`
- Create: `src/pages/[lang]/compare.astro`

注意：Astro 5 的 MDX 需要 `@astrojs/mdx` 集成。先用 `.astro` 实现 about（避免新依赖）；M5 想加 MDX 时再装。

- [ ] **Step 10.1: 写 `src/pages/[lang]/about.astro`（不是 .mdx）**

```astro
---
import SiteShell from '../../components/SiteShell.astro';
import { LOCALES, type Locale, t } from '../../lib/i18n';

export function getStaticPaths() {
  return LOCALES.map((lang) => ({ params: { lang } }));
}

const lang = Astro.params.lang as Locale;
---

<SiteShell locale={lang} pathWithoutLocale="/about" title={t(lang, 'nav_about')}>
  <h1 class="text-2xl font-bold mb-4">{t(lang, 'about_lang_title')}</h1>
  <p class="max-w-prose mb-4">{t(lang, 'about_lang_paragraph')}</p>

  <ul class="list-disc list-inside space-y-1 text-sm">
    <li><a href="https://sebastianraschka.com/llm-architecture-gallery/" target="_blank" rel="noopener">LLM Architecture Gallery (Sebastian Raschka) ↗</a></li>
    <li><a href="https://github.com/llmdex/llmdex/blob/main/docs/contributing.md" target="_blank" rel="noopener">{t(lang, 'about_contributing')} ↗</a></li>
  </ul>
</SiteShell>
```

- [ ] **Step 10.2: 写 `src/pages/[lang]/compare.astro`（M3 静态壳，M4 接交互）**

```astro
---
import SiteShell from '../../components/SiteShell.astro';
import { LOCALES, type Locale, t } from '../../lib/i18n';

export function getStaticPaths() {
  return LOCALES.map((lang) => ({ params: { lang } }));
}

const lang = Astro.params.lang as Locale;
---

<SiteShell locale={lang} pathWithoutLocale="/compare" title={t(lang, 'nav_compare')}>
  <h1 class="text-2xl font-bold mb-4">{t(lang, 'compare_placeholder_title')}</h1>
  <p class="muted">{t(lang, 'compare_placeholder_body')}</p>
</SiteShell>
```

- [ ] **Step 10.3: Commit**

```bash
git add src/pages/[lang]/about.astro src/pages/[lang]/compare.astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(pages): about + compare static shell (M3 task 10)"
```

---

## Task 11: FilterBar React island

**Files:**
- Create: `src/islands/FilterBar.tsx`

实现策略：
- 渲染搜索框 + 6 个过滤维度（family chips, params chips, attention chips, MoE toggle, context chips）
- 选项写死（family 当前是 `['qwen','deepseek','kimi','glm','minimax','gemma']`，attention 是 5 个）
- mount 时从 URL 读初始状态
- 任何控件变化 → 更新 URL（pushState） → 调用 applyFilter
- applyFilter：querySelectorAll(`[data-card="model"]`)，对每张卡按 data-* 比对，命中显示，未命中 `data-hidden="true"`
- 同时更新 `#model-count` 文本

**重要**：filter 不依赖 React 渲染卡片——卡片是 Astro 静态生成的。React 仅控制可见性。这样 island bundle 极小（~5KB gzip）。

- [ ] **Step 11.1: 写 `src/islands/FilterBar.tsx`**

```tsx
import { useEffect, useState } from 'react';

const FAMILIES = ['qwen', 'deepseek', 'kimi', 'glm', 'minimax', 'gemma'] as const;
const PARAMS_BUCKETS = ['lt_10b', '10_100b', '100_500b', '500b_plus'] as const;
const ATTENTIONS = ['mha', 'gqa', 'mqa', 'mla', 'hybrid'] as const;
const CONTEXTS = ['32k', '128k', '1m'] as const;

type Set<T extends string> = Record<T, boolean>;

interface Props {
  i18n: {
    search: string;
    family: string;
    params: string;
    attention: string;
    moe: string;
    context: string;
    clear: string;
    countTemplate: string; // "{n} 个模型" / "{n} models"
    paramsLabels: Record<typeof PARAMS_BUCKETS[number], string>;
    contextLabels: Record<typeof CONTEXTS[number], string>;
    yes: string;
    no: string;
  };
}

interface FilterState {
  q: string;
  family: typeof FAMILIES[number] | null;
  params: typeof PARAMS_BUCKETS[number] | null;
  attention: typeof ATTENTIONS[number] | null;
  moe: 'true' | 'false' | null;
  context: typeof CONTEXTS[number] | null;
}

const EMPTY_STATE: FilterState = { q: '', family: null, params: null, attention: null, moe: null, context: null };

function readState(): FilterState {
  const url = new URL(window.location.href);
  const p = url.searchParams;
  return {
    q: p.get('q') ?? '',
    family: (p.get('family') as FilterState['family']) ?? null,
    params: (p.get('params') as FilterState['params']) ?? null,
    attention: (p.get('attention') as FilterState['attention']) ?? null,
    moe: (p.get('moe') as FilterState['moe']) ?? null,
    context: (p.get('context') as FilterState['context']) ?? null,
  };
}

function writeState(s: FilterState): void {
  const url = new URL(window.location.href);
  const p = url.searchParams;
  const set = (k: keyof FilterState, v: string | null) => {
    if (v == null || v === '') p.delete(k);
    else p.set(k, v);
  };
  set('q', s.q);
  set('family', s.family);
  set('params', s.params);
  set('attention', s.attention);
  set('moe', s.moe);
  set('context', s.context);
  history.replaceState(null, '', `${url.pathname}?${p.toString()}`.replace(/\?$/, ''));
}

function matches(card: HTMLElement, s: FilterState): boolean {
  if (s.q) {
    const haystack = (
      (card.dataset.displayName ?? '') +
      ' ' +
      (card.dataset.slug ?? '') +
      ' ' +
      (card.dataset.family ?? '')
    ).toLowerCase();
    if (!haystack.includes(s.q.toLowerCase())) return false;
  }
  if (s.family && card.dataset.family !== s.family) return false;
  if (s.params && card.dataset.paramsBucket !== s.params) return false;
  if (s.attention && card.dataset.attention !== s.attention) return false;
  if (s.moe && card.dataset.moe !== s.moe) return false;
  if (s.context) {
    const buckets = (card.dataset.contextBuckets ?? '').split(',');
    if (!buckets.includes(s.context)) return false;
  }
  return true;
}

function applyFilter(s: FilterState, countTemplate: string): void {
  const cards = document.querySelectorAll<HTMLElement>('[data-card="model"]');
  let visible = 0;
  cards.forEach((card) => {
    const ok = matches(card, s);
    card.dataset.hidden = ok ? 'false' : 'true';
    if (ok) visible += 1;
  });
  const counter = document.getElementById('model-count');
  if (counter) counter.textContent = countTemplate.replace('{n}', String(visible));
}

export default function FilterBar(props: Props): JSX.Element {
  const { i18n } = props;
  const [state, setState] = useState<FilterState>(EMPTY_STATE);

  useEffect(() => {
    const initial = readState();
    setState(initial);
    applyFilter(initial, i18n.countTemplate);
  }, [i18n.countTemplate]);

  function update(patch: Partial<FilterState>): void {
    const next = { ...state, ...patch };
    setState(next);
    writeState(next);
    applyFilter(next, i18n.countTemplate);
  }

  function clear(): void {
    update(EMPTY_STATE);
  }

  function chip<T extends string>(active: T | null, value: T, label: string, key: keyof FilterState) {
    const isActive = active === value;
    return (
      <button
        type="button"
        onClick={() => update({ [key]: isActive ? null : value } as Partial<FilterState>)}
        className={
          'px-2 py-0.5 rounded text-xs border ' +
          (isActive
            ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] border-[var(--color-accent)]'
            : 'border-[var(--color-border)] muted')
        }
      >
        {label}
      </button>
    );
  }

  return (
    <div className="bg-[var(--color-bg)] border-b sticky top-0 z-10" style={{ borderColor: 'var(--color-border)' }}>
      <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center gap-2 text-sm">
        <input
          type="search"
          placeholder={i18n.search}
          value={state.q}
          onChange={(e) => update({ q: e.target.value })}
          className="card px-2 py-1 flex-1 min-w-[180px]"
          style={{ background: 'var(--color-card-bg)', borderColor: 'var(--color-border)' }}
        />
        <span className="muted">{i18n.family}:</span>
        {FAMILIES.map((f) => chip(state.family, f, f, 'family'))}
        <span className="muted">{i18n.params}:</span>
        {PARAMS_BUCKETS.map((p) => chip(state.params, p, i18n.paramsLabels[p], 'params'))}
        <span className="muted">{i18n.attention}:</span>
        {ATTENTIONS.map((a) => chip(state.attention, a, a.toUpperCase(), 'attention'))}
        <span className="muted">{i18n.moe}:</span>
        {chip(state.moe, 'true', i18n.yes, 'moe')}
        {chip(state.moe, 'false', i18n.no, 'moe')}
        <span className="muted">{i18n.context}:</span>
        {CONTEXTS.map((c) => chip(state.context, c, i18n.contextLabels[c], 'context'))}
        <button type="button" onClick={clear} className="ml-auto text-xs underline muted">
          {i18n.clear}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 11.2: Commit**

```bash
git add src/islands/FilterBar.tsx
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(island): FilterBar React island toggles card visibility via data-attrs (M3 task 11)"
```

---

## Task 12: 把 FilterBar 接到首页 + GPU 详情页

**Files:**
- Modify: `src/pages/[lang]/index.astro`
- Modify: `src/pages/[lang]/gpus/[slug].astro`

把 FilterBar 放到 SiteShell 的 `filter` slot；为同一个 GPU 详情页的"能跑哪些模型"区，可重用同一 FilterBar（M3 不是必需；先在首页接，gpu 详情页 M5 再接也行）。

为简化，本任务只在**首页**接 FilterBar。

- [ ] **Step 12.1: 修改 `src/pages/[lang]/index.astro`**

完整替换：

```astro
---
import SiteShell from '../../components/SiteShell.astro';
import ModelCard from '../../components/ModelCard.astro';
import FilterBar from '../../islands/FilterBar.tsx';
import { loadAllModels } from '../../lib/site-data';
import { LOCALES, type Locale, t } from '../../lib/i18n';

export function getStaticPaths() {
  return LOCALES.map((lang) => ({ params: { lang } }));
}

const lang = Astro.params.lang as Locale;
const entries = loadAllModels();

const filterI18n = {
  search: t(lang, 'filter_search_placeholder'),
  family: t(lang, 'filter_family'),
  params: t(lang, 'filter_params'),
  attention: t(lang, 'filter_attention'),
  moe: t(lang, 'filter_moe'),
  context: t(lang, 'filter_context'),
  clear: t(lang, 'filter_clear'),
  countTemplate: t(lang, 'filter_count', { n: '{n}' }),
  paramsLabels: {
    lt_10b: t(lang, 'params_bucket_lt_10b'),
    '10_100b': t(lang, 'params_bucket_10_100b'),
    '100_500b': t(lang, 'params_bucket_100_500b'),
    '500b_plus': t(lang, 'params_bucket_500b_plus'),
  },
  contextLabels: {
    '32k': t(lang, 'context_bucket_32k'),
    '128k': t(lang, 'context_bucket_128k'),
    '1m': t(lang, 'context_bucket_1m'),
  },
  yes: t(lang, 'yes'),
  no: t(lang, 'no'),
};
---

<SiteShell locale={lang} pathWithoutLocale="/" title={t(lang, 'nav_models')}>
  <FilterBar slot="filter" i18n={filterI18n} client:load />

  <h1 class="text-2xl font-bold mb-1">{t(lang, 'site_title')}</h1>
  <p class="muted mb-6">{t(lang, 'site_subtitle')}</p>

  <div id="model-count" class="text-sm muted mb-3">
    {t(lang, 'filter_count', { n: entries.length })}
  </div>

  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" id="model-grid">
    {entries.map((entry) => <ModelCard entry={entry} locale={lang} />)}
  </div>
</SiteShell>
```

注：`countTemplate` 用 `{ n: '{n}' }` 让 i18n 字符串保留 `{n}` 占位，让 island 在客户端再替换为真实数字。

- [ ] **Step 12.2: Commit**

```bash
git add src/pages/[lang]/index.astro
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(home): wire FilterBar island into homepage with i18n labels (M3 task 12)"
```

---

## Task 13: build smoke test

**Files:**
- Create: `tests/build.test.ts`

验证 `pnpm build` 能跑通，并产出关键 HTML 文件。

- [ ] **Step 13.1: 写 `tests/build.test.ts`**

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = resolve(ROOT, 'dist');

beforeAll(() => {
  // ensure derived.json exists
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
    // per-token KV from M2 derived: should appear in formatted form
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
```

- [ ] **Step 13.2: 跑 `pnpm test`**

Expected: 全部通过（M2 84 + i18n 5 + site-data 8 + build 8 ≈ 105 PASS）。Build 步骤可能需 30-60 秒。

- [ ] **Step 13.3: Commit**

```bash
git add tests/build.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "test(build): smoke-test Astro build output for all M3 pages (M3 task 13)"
```

---

## Task 14: 收尾 — CI 接 build + 全量验证

**Files:**
- Modify: `.github/workflows/ci.yml`（在 `derived` 后加 `build` 步骤）
- Modify: `.gitignore`（忽略 `dist/`、`.astro/`）

- [ ] **Step 14.1: 修改 `.github/workflows/ci.yml`**

在 `Derived` 步骤后追加：

```yaml
      - name: Build
        run: pnpm build
```

- [ ] **Step 14.2: 修改 `.gitignore` 确认包含**

读现有 `.gitignore`，确认有：
```
dist/
.astro/
```
（如果 Task 1 没加，现在补上。）

- [ ] **Step 14.3: 全量本地校验**

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm validate
pnpm derived
pnpm build
```
所有 exit 0。

- [ ] **Step 14.4: 验证 dist 目录结构**

```bash
find dist -name index.html | sort
```
Expected：
```
dist/index.html
dist/zh/index.html
dist/zh/about/index.html
dist/zh/compare/index.html
dist/zh/gpus/index.html
dist/zh/gpus/h200-141gb/index.html
dist/zh/models/deepseek-v3.2/index.html
dist/zh/models/gemma-4-27b/index.html
dist/en/index.html
dist/en/about/index.html
dist/en/compare/index.html
dist/en/gpus/index.html
dist/en/gpus/h200-141gb/index.html
dist/en/models/deepseek-v3.2/index.html
dist/en/models/gemma-4-27b/index.html
```
（共 15 个 HTML：1 根 + 7 zh + 7 en）

- [ ] **Step 14.5: Commit**

```bash
git add .github/workflows/ci.yml .gitignore
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "ci: add 'pnpm build' step + ignore dist/.astro (M3 task 14)"
```

- [ ] **Step 14.6: M3 完成提示**

输出：
```
✓ M3 静态页面 + 过滤栏完成。
  - 15 个静态 HTML 在 dist/
  - 双语骨架（zh 全填，en 已含 dictionary）
  - 唯一 React island = FilterBar（toggle data-attrs，bundle 极小）
  - KV 表静态预渲染，Raschka callout，配方表
  - CI 已接入 build

下一步：M4 交互 islands（KVCalculator、AgentSimulator、ComparePanel、FeedbackButton）。
       请重新运行 superpowers:writing-plans。
```

---

## 后续里程碑

| 里程碑 | 主要交付 | Spec 引用 |
|---|---|---|
| **M4 · 交互 islands** | KVCalculator / AgentSimulator / ComparePanel / FeedbackButton；URL ↔ store；🚩 反馈 | §4.1–4.3 §5.2 §7-M4 |
| **M5 · 全量数据 + 上线** | 其余 9 模型 + 4 GPU YAML；HF cross-check；Giscus；Cloudflare Pages | §1.4–1.5 §5.1 第 2 层 §5.4 §7-M5 |
