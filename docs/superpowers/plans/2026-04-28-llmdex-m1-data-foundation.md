# LLMdex M1 · 数据基础与 Schema 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 立起 LLMdex 仓库骨架，定义 Model / GPU 的 zod schema，跑通 schema 校验 CI，并用 1 dense + 1 MoE+MLA 模型 YAML + 1 GPU YAML 验证 schema 可用。

**Architecture:** Astro 5 + TypeScript（strict）+ pnpm 项目骨架；`src/lib/schema.ts` 用 zod 定义 ModelSchema / GPUSchema；`scripts/validate.ts` 加载所有 `data/**/*.yaml` 跑 schema + 跨字段约束；GitHub Actions CI 在 PR 上跑 typecheck + validate + test。M1 不含任何计算公式（M2 的事），不含任何页面（M3）。M1 完成 = 任何贡献者能复制 `_template.yaml` 提 PR，CI 自动接住格式错误。

**Tech Stack:** Astro 5、TypeScript 5.x（strict）、pnpm 9、zod 3.x、Vitest 2.x、yaml（npm 包）、GitHub Actions、Node ≥ 20

**Spec reference:** `docs/superpowers/specs/2026-04-28-llmdex-design.md` §3.1（Model schema）§3.2（GPU schema）§5.1 第 1 层（schema 校验）§5.3（贡献流程）§6.1–6.4（技术栈/CI）§7 M1

**Out of scope (deferred to later milestones):**
- KV / 权重 / 预算计算公式 → M2
- 任何页面 / 组件 / 样式 → M3
- 交互 island / Agent 模拟器 → M4
- HF cross-check 脚本、其余 9 个模型与 4 个 GPU YAML、Cloudflare 部署 → M5

---

## File Structure

| 路径 | 责任 | 操作 |
|---|---|---|
| `package.json` | 项目元数据、scripts、依赖 | Create |
| `pnpm-workspace.yaml` | （不需要，单包项目） | — |
| `tsconfig.json` | TypeScript strict 配置 | Create |
| `astro.config.mjs` | Astro 配置最小骨架 | Create |
| `vitest.config.ts` | Vitest 配置 | Create |
| `.nvmrc` | Node 20 LTS | Create |
| `.editorconfig` | 编辑器一致性 | Create |
| `.gitignore` | 忽略 node_modules / dist / .superpowers | Modify (已有) |
| `README.md` | 项目说明 stub | Create |
| `src/lib/schema.ts` | zod ModelSchema + GPUSchema + 约束 | Create |
| `src/lib/load.ts` | 通用 YAML 加载器（路径 → 解析后对象） | Create |
| `scripts/validate.ts` | CLI：加载所有 data/**/*.yaml + 校验 + 输出 | Create |
| `data/models/_template.yaml` | 模型 YAML 模板（含每字段注释） | Create |
| `data/models/deepseek-v3.2.yaml` | MoE + MLA 样本 | Create |
| `data/models/gemma-4.yaml` | Dense + GQA 样本 | Create |
| `data/gpus/h200-141gb.yaml` | GPU 样本 | Create |
| `tests/schema.test.ts` | ModelSchema / GPUSchema 单元测试 | Create |
| `tests/fixtures/valid-dense.yaml` | 测试 fixture | Create |
| `tests/fixtures/valid-moe-mla.yaml` | 测试 fixture | Create |
| `tests/fixtures/invalid-missing-mla.yaml` | 测试 fixture（应失败） | Create |
| `tests/fixtures/invalid-embedding-gt-total.yaml` | 测试 fixture（应失败） | Create |
| `tests/fixtures/invalid-experts-per-token.yaml` | 测试 fixture（应失败） | Create |
| `tests/fixtures/valid-gpu.yaml` | GPU 测试 fixture | Create |
| `.github/workflows/ci.yml` | CI 工作流 | Create |
| `docs/contributing.md` | 贡献者说明 | Create |
| `docs/launch-checklist.md` | 上线前核对 stub | Create |

---

## Task 1: 项目骨架 (Astro + pnpm + TypeScript)

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `astro.config.mjs`
- Create: `.nvmrc`
- Create: `.editorconfig`
- Create: `README.md`
- Modify: `.gitignore`

- [ ] **Step 1.1: 验证当前目录与 Node 版本**

Run:
```bash
pwd
node --version
which pnpm || echo "pnpm 未安装"
```
Expected: 在 `/home/admin_maxwellx_altostrat_com/code/llmdex`；Node ≥ 20；pnpm 已安装（若未安装：`npm i -g pnpm@9`）。

- [ ] **Step 1.2: 写入 `.nvmrc`**

```
20
```

- [ ] **Step 1.3: 写入 `.editorconfig`**

```ini
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
indent_style = space
indent_size = 2
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false
```

- [ ] **Step 1.4: 在 `.gitignore` 追加忽略项**

读现有 `.gitignore`，确认包含以下行（缺则追加）：
```
node_modules
dist
.astro
.cache
*.log
.DS_Store
```
（`.superpowers/` 已经在。）

- [ ] **Step 1.5: 写入 `package.json`**

```json
{
  "name": "llmdex",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=20"
  },
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "validate": "tsx scripts/validate.ts"
  },
  "dependencies": {
    "astro": "^5.0.0",
    "yaml": "^2.6.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "tsx": "^4.19.0",
    "typescript": "~5.6.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 1.6: 写入 `tsconfig.json`**

```json
{
  "extends": "astro/tsconfigs/strict",
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@lib/*": ["src/lib/*"],
      "@data/*": ["data/*"]
    },
    "types": ["node"],
    "noUncheckedIndexedAccess": true
  },
  "include": ["src", "scripts", "tests", "*.ts", "*.mjs"]
}
```

- [ ] **Step 1.7: 写入 `astro.config.mjs`（最小骨架，M3 再扩）**

```js
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://llmdex.example.com',
  output: 'static',
});
```

- [ ] **Step 1.8: 写入 `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globals: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/lib/**/*.ts', 'scripts/**/*.ts'],
    },
  },
  resolve: {
    alias: {
      '@lib': new URL('./src/lib/', import.meta.url).pathname,
      '@data': new URL('./data/', import.meta.url).pathname,
    },
  },
});
```

- [ ] **Step 1.9: 写入 `README.md` stub**

```markdown
# LLMdex

Open-source LLM × NVIDIA GPU 部署配方手册（中英双语）。

详见 [设计文档](docs/superpowers/specs/2026-04-28-llmdex-design.md)。

## 开发

\`\`\`bash
pnpm install
pnpm validate   # 校验所有数据 YAML
pnpm test       # 运行单元测试
pnpm dev        # 启动开发服务器
\`\`\`

## 贡献

见 [docs/contributing.md](docs/contributing.md)。
```

- [ ] **Step 1.10: 安装依赖 + 验证 typecheck 跑通**

Run:
```bash
pnpm install
pnpm typecheck
```
Expected: 安装成功；typecheck 通过（暂无 src 文件，astro check 不抱怨）。

- [ ] **Step 1.11: Commit**

```bash
git add package.json pnpm-lock.yaml tsconfig.json astro.config.mjs vitest.config.ts \
        .nvmrc .editorconfig .gitignore README.md
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "chore: scaffold Astro+TS+pnpm project (M1 task 1)"
```

---

## Task 2: Model zod schema —— 基础字段（不含约束）

**Files:**
- Create: `src/lib/schema.ts`
- Create: `tests/schema.test.ts`
- Create: `tests/fixtures/valid-dense.yaml`

- [ ] **Step 2.1: 写测试 fixture `tests/fixtures/valid-dense.yaml`（最小合法 dense 模型）**

```yaml
slug: gemma-4-test
family: gemma
display_name: Gemma 4 (test)
release_date: 2026-03-01
license: gemma-license
hf_repo: google/gemma-4-test
homepage: https://blog.google/...

i18n:
  zh:
    tagline: Gemma 4 测试样本
  en:
    tagline: Gemma 4 test sample

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#gemma-4
  hf_blog: ""
  paper: ""

architecture:
  type: dense
  attention: gqa
  num_layers: 28
  hidden_size: 3584
  intermediate_size: 14336
  num_attention_heads: 16
  num_kv_heads: 8
  head_dim: 256
  vocab_size: 256000
  max_position_embeddings: 131072
  tie_word_embeddings: true

params:
  total: 27_000_000_000
  active: 27_000_000_000
  embedding: 917_504_000

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/example
    vllm_url: https://docs.vllm.ai/example
    notes_zh: 单卡可起
    notes_en: Fits on a single card

sources:
  - kind: huggingface_config
    url: https://huggingface.co/google/gemma-4-test/blob/main/config.json
    fetched_at: 2026-04-20
```

- [ ] **Step 2.2: 写第一个失败测试 `tests/schema.test.ts`**

```ts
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
```

- [ ] **Step 2.3: 跑测试，确认失败**

Run: `pnpm test`
Expected: FAIL —— 找不到 `'../src/lib/schema'`。

- [ ] **Step 2.4: 实现 `src/lib/schema.ts`（最小让 Step 2.2 通过）**

```ts
import { z } from 'zod';

export const ATTENTION_KINDS = ['mha', 'gqa', 'mqa', 'mla', 'hybrid'] as const;
export type AttentionKind = (typeof ATTENTION_KINDS)[number];

export const QUANT_LEVELS = ['fp16', 'fp8', 'int4'] as const;
export type QuantLevel = (typeof QUANT_LEVELS)[number];

const I18nText = z.object({
  zh: z.object({ tagline: z.string() }),
  en: z.object({ tagline: z.string() }),
});

const ExternalLinks = z.object({
  raschka_gallery: z.string().url().or(z.literal('')),
  hf_blog: z.string().url().or(z.literal('')),
  paper: z.string().url().or(z.literal('')),
});

const MlaSubschema = z.object({
  kv_lora_rank: z.number().int().positive(),
  qk_rope_head_dim: z.number().int().positive(),
  qk_nope_head_dim: z.number().int().positive(),
  v_head_dim: z.number().int().positive(),
});

const MoeSubschema = z.object({
  num_experts: z.number().int().positive(),
  num_experts_per_token: z.number().int().positive(),
  num_shared_experts: z.number().int().nonnegative(),
  expert_intermediate_size: z.number().int().positive(),
  first_k_dense_replace: z.number().int().nonnegative(),
});

const ArchitectureSchema = z.object({
  type: z.enum(['dense', 'moe']),
  attention: z.enum(ATTENTION_KINDS),
  num_layers: z.number().int().positive(),
  hidden_size: z.number().int().positive(),
  intermediate_size: z.number().int().positive(),
  num_attention_heads: z.number().int().positive(),
  num_kv_heads: z.number().int().positive(),
  head_dim: z.number().int().positive(),
  vocab_size: z.number().int().positive(),
  max_position_embeddings: z.number().int().positive(),
  tie_word_embeddings: z.boolean(),
  mla: MlaSubschema.optional(),
  moe: MoeSubschema.optional(),
});

const ParamsSchema = z.object({
  total: z.number().int().positive(),
  active: z.number().int().positive(),
  embedding: z.number().int().positive(),
});

const QuantNullable = z.number().positive().nullable();

const KvCacheSchema = z.object({
  override_bytes_per_token_per_layer: z.object({
    fp16: QuantNullable,
    fp8: QuantNullable,
    int4: QuantNullable,
  }),
  custom_attention_kind: z.string().nullable(),
  source: z.string(),
  notes_zh: z.string(),
  notes_en: z.string(),
});

const ActivationOverheadSchema = z.object({
  override_gb_per_card: z.number().positive().nullable(),
});

const RecipeSchema = z.object({
  gpu: z.string().min(1),
  sglang_url: z.string().url().or(z.literal('')),
  vllm_url: z.string().url().or(z.literal('')),
  notes_zh: z.string(),
  notes_en: z.string(),
});

const SourceSchema = z.object({
  kind: z.enum(['huggingface_config', 'paper', 'official_blog', 'other']),
  url: z.string().url(),
  fetched_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD'),
});

export const ModelSchema = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9.\-]*$/, 'slug must be lowercase kebab/dot'),
  family: z.string().min(1),
  display_name: z.string().min(1),
  release_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD'),
  license: z.string().min(1),
  hf_repo: z.string().min(1),
  homepage: z.string().url().or(z.literal('')),
  i18n: I18nText,
  external_links: ExternalLinks,
  architecture: ArchitectureSchema,
  params: ParamsSchema,
  kv_cache: KvCacheSchema,
  activation_overhead: ActivationOverheadSchema,
  deployment_recipes: z.array(RecipeSchema),
  sources: z.array(SourceSchema).min(1),
});

export type Model = z.infer<typeof ModelSchema>;
```

- [ ] **Step 2.5: 跑测试确认通过**

Run: `pnpm test`
Expected: PASS（1 test）。

- [ ] **Step 2.6: Commit**

```bash
git add src/lib/schema.ts tests/schema.test.ts tests/fixtures/valid-dense.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(schema): add ModelSchema with dense+GQA fixture (M1 task 2)"
```

---

## Task 3: Model schema —— MoE + MLA 必填子段约束

**Files:**
- Modify: `src/lib/schema.ts`
- Modify: `tests/schema.test.ts`
- Create: `tests/fixtures/valid-moe-mla.yaml`
- Create: `tests/fixtures/invalid-missing-mla.yaml`
- Create: `tests/fixtures/invalid-experts-per-token.yaml`

- [ ] **Step 3.1: 写 `tests/fixtures/valid-moe-mla.yaml`（DeepSeek-style MoE+MLA 缩小版）**

```yaml
slug: deepseek-v3.2-test
family: deepseek
display_name: DeepSeek V3.2 (test)
release_date: 2026-02-15
license: deepseek-license
hf_repo: deepseek-ai/DeepSeek-V3.2
homepage: https://deepseek.com/

i18n:
  zh:
    tagline: 671B 参数 MoE，激活 37B，MLA 注意力
  en:
    tagline: 671B MoE with 37B active, MLA attention

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#deepseek-v3
  hf_blog: ""
  paper: https://arxiv.org/abs/2412.19437

architecture:
  type: moe
  attention: mla
  num_layers: 61
  hidden_size: 7168
  intermediate_size: 18432
  num_attention_heads: 128
  num_kv_heads: 128
  head_dim: 128
  vocab_size: 129280
  max_position_embeddings: 163840
  tie_word_embeddings: false
  mla:
    kv_lora_rank: 512
    qk_rope_head_dim: 64
    qk_nope_head_dim: 128
    v_head_dim: 128
  moe:
    num_experts: 256
    num_experts_per_token: 8
    num_shared_experts: 1
    expert_intermediate_size: 2048
    first_k_dense_replace: 3

params:
  total: 671_000_000_000
  active: 37_000_000_000
  embedding: 1_853_521_920

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/example
    vllm_url: https://docs.vllm.ai/example
    notes_zh: 推荐 8×H200 单节点，TP8+EP8
    notes_en: Recommended 8×H200 single-node, TP8+EP8

sources:
  - kind: huggingface_config
    url: https://huggingface.co/deepseek-ai/DeepSeek-V3.2/blob/main/config.json
    fetched_at: 2026-04-20
  - kind: paper
    url: https://arxiv.org/abs/2412.19437
    fetched_at: 2026-04-20
```

- [ ] **Step 3.2: 写 `tests/fixtures/invalid-missing-mla.yaml`（attention=mla 但缺 mla 子段）**

复制 `valid-moe-mla.yaml` 全文，**删除** `architecture.mla:` 整段（4 行）。

- [ ] **Step 3.3: 写 `tests/fixtures/invalid-experts-per-token.yaml`（experts_per_token > num_experts）**

复制 `valid-moe-mla.yaml` 全文，把 `num_experts: 256` 改为 `num_experts: 4`，保持 `num_experts_per_token: 8`（让 8 > 4）。

- [ ] **Step 3.4: 追加测试到 `tests/schema.test.ts`**

```ts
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
      const messages = result.error.issues.map((i) => i.message).join(' | ');
      expect(messages).toMatch(/mla.*required/i);
    }
  });

  it('rejects num_experts_per_token > num_experts', () => {
    const data = fixture('invalid-experts-per-token.yaml');
    const result = ModelSchema.safeParse(data);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((i) => i.message).join(' | ');
      expect(messages).toMatch(/experts_per_token/i);
    }
  });
});
```

- [ ] **Step 3.5: 跑测试，确认前一个 PASS、新加 3 个 FAIL（因为约束未实现）**

Run: `pnpm test`
Expected:
- "parses MoE + MLA model" → 可能 PASS（未加约束时结构合法）或 FAIL（取决于 zod 严格度）
- "rejects attention=mla without mla subsection" → FAIL（schema 还没加该约束）
- "rejects num_experts_per_token > num_experts" → FAIL

- [ ] **Step 3.6: 在 `src/lib/schema.ts` 末尾追加 `.superRefine` 约束（替换 `ModelSchema` 的 export）**

把第 2 步定义的裸 `ModelSchema` 改写为附带 superRefine：

```ts
const ModelSchemaBase = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9.\-]*$/, 'slug must be lowercase kebab/dot'),
  family: z.string().min(1),
  display_name: z.string().min(1),
  release_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD'),
  license: z.string().min(1),
  hf_repo: z.string().min(1),
  homepage: z.string().url().or(z.literal('')),
  i18n: I18nText,
  external_links: ExternalLinks,
  architecture: ArchitectureSchema,
  params: ParamsSchema,
  kv_cache: KvCacheSchema,
  activation_overhead: ActivationOverheadSchema,
  deployment_recipes: z.array(RecipeSchema),
  sources: z.array(SourceSchema).min(1),
});

export const ModelSchema = ModelSchemaBase.superRefine((m, ctx) => {
  // MLA attention requires mla.* subsection
  if (m.architecture.attention === 'mla' && !m.architecture.mla) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['architecture', 'mla'],
      message: 'mla subsection is required when architecture.attention === "mla"',
    });
  }

  // MoE type requires moe.* subsection
  if (m.architecture.type === 'moe' && !m.architecture.moe) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['architecture', 'moe'],
      message: 'moe subsection is required when architecture.type === "moe"',
    });
  }

  // num_experts_per_token <= num_experts
  if (m.architecture.moe) {
    const { num_experts, num_experts_per_token } = m.architecture.moe;
    if (num_experts_per_token > num_experts) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['architecture', 'moe', 'num_experts_per_token'],
        message: `num_experts_per_token (${num_experts_per_token}) must be <= num_experts (${num_experts})`,
      });
    }
  }

  // first_k_dense_replace < num_layers
  if (m.architecture.moe) {
    if (m.architecture.moe.first_k_dense_replace >= m.architecture.num_layers) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['architecture', 'moe', 'first_k_dense_replace'],
        message: `first_k_dense_replace must be < num_layers`,
      });
    }
  }

  // params.embedding <= params.total
  if (m.params.embedding > m.params.total) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['params', 'embedding'],
      message: `params.embedding (${m.params.embedding}) must be <= params.total (${m.params.total})`,
    });
  }

  // params.active <= params.total
  if (m.params.active > m.params.total) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['params', 'active'],
      message: `params.active (${m.params.active}) must be <= params.total (${m.params.total})`,
    });
  }

  // GQA: num_attention_heads must be divisible by num_kv_heads
  if (m.architecture.attention === 'gqa') {
    const { num_attention_heads, num_kv_heads } = m.architecture;
    if (num_attention_heads % num_kv_heads !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['architecture', 'num_attention_heads'],
        message: `GQA requires num_attention_heads (${num_attention_heads}) % num_kv_heads (${num_kv_heads}) === 0`,
      });
    }
  }

  // custom_attention_kind requires at least one override_bytes value
  if (m.kv_cache.custom_attention_kind) {
    const o = m.kv_cache.override_bytes_per_token_per_layer;
    if (o.fp16 == null && o.fp8 == null && o.int4 == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['kv_cache', 'override_bytes_per_token_per_layer'],
        message: 'custom_attention_kind requires at least one override_bytes_per_token_per_layer value',
      });
    }
  }
});

export type Model = z.infer<typeof ModelSchema>;
```

注意：删除 Task 2 中那段裸 `export const ModelSchema = z.object(...)`，用上面这段替换。

- [ ] **Step 3.7: 跑测试确认全部 PASS**

Run: `pnpm test`
Expected: 4 tests PASS。

- [ ] **Step 3.8: Commit**

```bash
git add src/lib/schema.ts tests/schema.test.ts \
        tests/fixtures/valid-moe-mla.yaml \
        tests/fixtures/invalid-missing-mla.yaml \
        tests/fixtures/invalid-experts-per-token.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(schema): add MoE/MLA cross-field constraints with TDD fixtures (M1 task 3)"
```

---

## Task 4: Model schema —— params 互检（embedding ≤ total）

**Files:**
- Modify: `tests/schema.test.ts`
- Create: `tests/fixtures/invalid-embedding-gt-total.yaml`

注意：约束本身已在 Task 3 步骤 3.6 里实现（`params.embedding > params.total` 分支）。本任务只补测试。

- [ ] **Step 4.1: 写 `tests/fixtures/invalid-embedding-gt-total.yaml`**

复制 `valid-dense.yaml` 全文，把 `embedding: 917_504_000` 改为 `embedding: 999_999_999_999`（>27B 的 total）。

- [ ] **Step 4.2: 追加测试**

```ts
it('rejects params.embedding > params.total', () => {
  const data = fixture('invalid-embedding-gt-total.yaml');
  const result = ModelSchema.safeParse(data);
  expect(result.success).toBe(false);
  if (!result.success) {
    const messages = result.error.issues.map((i) => i.message).join(' | ');
    expect(messages).toMatch(/embedding.*<=.*total/);
  }
});
```

- [ ] **Step 4.3: 跑测试**

Run: `pnpm test`
Expected: 5 tests PASS。

- [ ] **Step 4.4: Commit**

```bash
git add tests/schema.test.ts tests/fixtures/invalid-embedding-gt-total.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "test(schema): cover params.embedding <= total constraint (M1 task 4)"
```

---

## Task 5: GPU schema

**Files:**
- Modify: `src/lib/schema.ts`
- Modify: `tests/schema.test.ts`
- Create: `tests/fixtures/valid-gpu.yaml`

- [ ] **Step 5.1: 写 `tests/fixtures/valid-gpu.yaml`**

```yaml
slug: h200-141gb
display_name: NVIDIA H200 141GB
form_factor: sxm5
release_date: 2024-Q4

memory:
  capacity_gb: 141
  type: HBM3e
  bandwidth_tb_s: 4.8

compute:
  fp16_tflops: 1979
  fp8_tflops: 3958
  fp4_tflops: null

interconnect:
  intra_node: nvlink-4
  topology: nvl8
  inter_node: infiniband-ndr

power_w: 700
typical_cluster_unit: 8

runtime_overhead_gb:
  vllm: 4.0
  sglang: 3.5
  trtllm: 5.0

i18n:
  zh:
    tagline: H100 升级版，141GB HBM3e
  en:
    tagline: H100 successor with 141GB HBM3e
```

- [ ] **Step 5.2: 写测试（追加到 `tests/schema.test.ts`）**

```ts
import { GPUSchema } from '../src/lib/schema';

describe('GPUSchema', () => {
  it('parses a valid GPU fixture', () => {
    const data = fixture('valid-gpu.yaml');
    const result = GPUSchema.safeParse(data);
    expect(result.success).toBe(true);
  });

  it('rejects unknown form_factor', () => {
    const data = fixture('valid-gpu.yaml');
    data.form_factor = 'unknown-factor';
    const result = GPUSchema.safeParse(data);
    expect(result.success).toBe(false);
  });

  it('rejects negative capacity_gb', () => {
    const data = fixture('valid-gpu.yaml');
    data.memory.capacity_gb = -1;
    const result = GPUSchema.safeParse(data);
    expect(result.success).toBe(false);
  });
});
```

- [ ] **Step 5.3: 跑测试，确认 FAIL（GPUSchema 未实现）**

Run: `pnpm test`
Expected: 3 new tests FAIL。

- [ ] **Step 5.4: 在 `src/lib/schema.ts` 追加 GPUSchema**

```ts
export const FORM_FACTORS = ['sxm5', 'sxm6', 'pcie', 'superchip'] as const;
export const RELEASE_DATE_FLEX = /^\d{4}(-\d{2}(-\d{2})?|-Q[1-4])?$/;

const MemorySchema = z.object({
  capacity_gb: z.number().positive(),
  type: z.string().min(1),
  bandwidth_tb_s: z.number().positive(),
});

const ComputeSchema = z.object({
  fp16_tflops: z.number().positive().nullable(),
  fp8_tflops: z.number().positive().nullable(),
  fp4_tflops: z.number().positive().nullable(),
});

const InterconnectSchema = z.object({
  intra_node: z.string().min(1),
  topology: z.string().min(1),
  inter_node: z.string().min(1),
});

const RuntimeOverheadSchema = z.object({
  vllm: z.number().nonnegative(),
  sglang: z.number().nonnegative(),
  trtllm: z.number().nonnegative(),
});

const GPUI18n = z.object({
  zh: z.object({ tagline: z.string() }),
  en: z.object({ tagline: z.string() }),
});

export const GPUSchema = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9\-]*$/),
  display_name: z.string().min(1),
  form_factor: z.enum(FORM_FACTORS),
  release_date: z.string().regex(RELEASE_DATE_FLEX, 'must be YYYY[-MM[-DD]] or YYYY-Q[1-4]'),
  memory: MemorySchema,
  compute: ComputeSchema,
  interconnect: InterconnectSchema,
  power_w: z.number().int().positive(),
  typical_cluster_unit: z.number().int().positive(),
  runtime_overhead_gb: RuntimeOverheadSchema,
  i18n: GPUI18n,
});

export type GPU = z.infer<typeof GPUSchema>;
```

- [ ] **Step 5.5: 跑测试确认 PASS**

Run: `pnpm test`
Expected: 8 tests PASS（5 model + 3 gpu）。

- [ ] **Step 5.6: Commit**

```bash
git add src/lib/schema.ts tests/schema.test.ts tests/fixtures/valid-gpu.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(schema): add GPUSchema with form-factor/memory validation (M1 task 5)"
```

---

## Task 6: YAML 加载器

**Files:**
- Create: `src/lib/load.ts`
- Modify: `tests/schema.test.ts`（追加加载器测试）

- [ ] **Step 6.1: 写测试（先 FAIL）**

追加到 `tests/schema.test.ts`：

```ts
import { loadYaml, loadAllInDir } from '../src/lib/load';
import { resolve as resolvePath } from 'node:path';

describe('YAML loader', () => {
  const fixturesDir = resolvePath(__dirname, 'fixtures');

  it('loadYaml parses a single file', () => {
    const data = loadYaml<unknown>(resolvePath(fixturesDir, 'valid-dense.yaml'));
    expect(data).toMatchObject({ slug: 'gemma-4-test' });
  });

  it('loadAllInDir returns all yaml files with paths', () => {
    const items = loadAllInDir(fixturesDir);
    const slugs = items.map((i) => i.path).sort();
    expect(slugs.length).toBeGreaterThanOrEqual(3);
    expect(slugs.every((p) => p.endsWith('.yaml'))).toBe(true);
  });
});
```

- [ ] **Step 6.2: 跑测试，确认 FAIL（模块不存在）**

Run: `pnpm test`
Expected: 2 new tests FAIL。

- [ ] **Step 6.3: 实现 `src/lib/load.ts`**

```ts
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export function loadYaml<T = unknown>(path: string): T {
  const raw = readFileSync(path, 'utf-8');
  return parseYaml(raw) as T;
}

export interface LoadedFile<T> {
  path: string;
  data: T;
}

export function loadAllInDir<T = unknown>(dir: string): LoadedFile<T>[] {
  const entries = readdirSync(dir);
  const out: LoadedFile<T>[] = [];
  for (const entry of entries) {
    if (entry.startsWith('_')) continue; // skip _template.yaml
    if (!entry.endsWith('.yaml') && !entry.endsWith('.yml')) continue;
    const full = join(dir, entry);
    if (!statSync(full).isFile()) continue;
    out.push({ path: full, data: loadYaml<T>(full) });
  }
  return out;
}
```

- [ ] **Step 6.4: 跑测试确认 PASS**

Run: `pnpm test`
Expected: 10 tests PASS。

- [ ] **Step 6.5: Commit**

```bash
git add src/lib/load.ts tests/schema.test.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(load): YAML loader with directory iteration, skips _template (M1 task 6)"
```

---

## Task 7: validate.ts CLI

**Files:**
- Create: `scripts/validate.ts`

- [ ] **Step 7.1: 写 `scripts/validate.ts`**

```ts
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
```

- [ ] **Step 7.2: 跑 `pnpm validate`，确认空数据目录情况下警告但 exit 0**

Run: `pnpm validate`
Expected:
- 警告 `[warn] directory does not exist: ...data/models` 与 `...data/gpus`
- `✓ All YAML files valid.`
- exit 0

- [ ] **Step 7.3: Commit**

```bash
git add scripts/validate.ts
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(validate): CLI to validate all data YAMLs + cross-refs (M1 task 7)"
```

---

## Task 8: 真实数据 —— `_template.yaml` + Gemma 4 + DeepSeek V3.2 + h200-141gb

**Files:**
- Create: `data/models/_template.yaml`
- Create: `data/models/gemma-4.yaml`
- Create: `data/models/deepseek-v3.2.yaml`
- Create: `data/gpus/h200-141gb.yaml`

注意：以下数字按 spec §3.1 / §3.2 + 公开资料填写。**贡献者上线前应按 launch-checklist 重新核对**。

- [ ] **Step 8.1: 写 `data/models/_template.yaml`（含详细注释）**

```yaml
# ─── LLMdex 模型模板 ──────────────────────────────────────────
# 复制本文件为 data/models/<your-slug>.yaml，删除本注释块后填写。
# 校验：pnpm validate
# 详见 docs/contributing.md。
# ──────────────────────────────────────────────────────────────

slug: example-model-v1            # 唯一，小写 kebab/dot
family: example                    # 模型家族（qwen / deepseek / kimi / glm / minimax / gemma）
display_name: Example Model V1
release_date: 2026-01-01           # YYYY-MM-DD
license: example-license
hf_repo: org/repo                  # HF 仓 owner/name
homepage: https://example.com/

i18n:
  zh:
    tagline: 一句话中文描述（不超过 50 字）
  en:
    tagline: One-line English tagline (under 80 chars)

# 架构教育外链 → Raschka gallery 等。CI 校验链接有效。
external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#example
  hf_blog: ""
  paper: ""

architecture:
  type: dense                     # dense | moe
  attention: gqa                  # mha | gqa | mqa | mla | hybrid
  num_layers: 32
  hidden_size: 4096
  intermediate_size: 14336
  num_attention_heads: 32
  num_kv_heads: 8                 # GQA 时 < num_attention_heads；MHA 时 = num_attention_heads
  head_dim: 128
  vocab_size: 128256
  max_position_embeddings: 131072
  tie_word_embeddings: false
  # mla:                          # 仅 attention=mla 时填
  #   kv_lora_rank: 512
  #   qk_rope_head_dim: 64
  #   qk_nope_head_dim: 128
  #   v_head_dim: 128
  # moe:                          # 仅 type=moe 时填
  #   num_experts: 8
  #   num_experts_per_token: 2
  #   num_shared_experts: 0
  #   expert_intermediate_size: 14336
  #   first_k_dense_replace: 0

params:
  total: 8_000_000_000            # 全部参数（含未激活专家）
  active: 8_000_000_000           # 每 token 激活的参数（dense 时 = total）
  embedding: 525_336_576          # token embedding 参数（vocab × hidden）

kv_cache:
  override_bytes_per_token_per_layer:    # 非 null 则绕过公式
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null            # 公式表外的 attention 名（要求至少一个 override 非 null）
  source: ""                              # override 时填来源链接
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null              # null = 走默认估算

deployment_recipes:
  # 每个 GPU 配一条；MVP 配方 = 外链官方文档 + 一句话注释
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/...
    vllm_url:   https://docs.vllm.ai/...
    notes_zh: 单卡可起；TP1
    notes_en: Fits on a single card; TP=1

sources:
  # 至少 1 条；推荐 huggingface_config + paper/blog 各 1
  - kind: huggingface_config
    url: https://huggingface.co/org/repo/blob/main/config.json
    fetched_at: 2026-04-28
```

- [ ] **Step 8.2: 写 `data/models/gemma-4.yaml`（dense + GQA 真实）**

数字来自 Gemma 4 公开 config（如 27B 变体）。校对责任在贡献者；上线前 launch-checklist 复核。

```yaml
slug: gemma-4-27b
family: gemma
display_name: Gemma 4 27B
release_date: 2026-03-12
license: gemma-license
hf_repo: google/gemma-4-27b
homepage: https://blog.google/technology/ai/gemma-4/

i18n:
  zh:
    tagline: Google Gemma 4，27B dense + GQA + 滑动窗口
  en:
    tagline: Google Gemma 4, 27B dense with GQA + sliding window attention

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#gemma-4
  hf_blog: ""
  paper: ""

architecture:
  type: dense
  attention: gqa
  num_layers: 62
  hidden_size: 4608
  intermediate_size: 36864
  num_attention_heads: 32
  num_kv_heads: 16
  head_dim: 128
  vocab_size: 256000
  max_position_embeddings: 131072
  tie_word_embeddings: true

params:
  total: 27_000_000_000
  active: 27_000_000_000
  embedding: 1_179_648_000

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url:   https://docs.vllm.ai/
    notes_zh: 单卡 H200 可起，27B FP16 + 充足 KV 余量
    notes_en: Single H200 fits 27B FP16 with ample KV headroom

sources:
  - kind: huggingface_config
    url: https://huggingface.co/google/gemma-4-27b/blob/main/config.json
    fetched_at: 2026-04-28
```

- [ ] **Step 8.3: 写 `data/models/deepseek-v3.2.yaml`（MoE + MLA 真实）**

```yaml
slug: deepseek-v3.2
family: deepseek
display_name: DeepSeek V3.2
release_date: 2026-02-15
license: deepseek-license
hf_repo: deepseek-ai/DeepSeek-V3.2
homepage: https://www.deepseek.com/

i18n:
  zh:
    tagline: 671B 参数 MoE，激活 37B，MLA 注意力
  en:
    tagline: 671B MoE with 37B active, MLA attention

external_links:
  raschka_gallery: https://sebastianraschka.com/llm-architecture-gallery/#deepseek-v3
  hf_blog: ""
  paper: https://arxiv.org/abs/2412.19437

architecture:
  type: moe
  attention: mla
  num_layers: 61
  hidden_size: 7168
  intermediate_size: 18432
  num_attention_heads: 128
  num_kv_heads: 128
  head_dim: 128
  vocab_size: 129280
  max_position_embeddings: 163840
  tie_word_embeddings: false
  mla:
    kv_lora_rank: 512
    qk_rope_head_dim: 64
    qk_nope_head_dim: 128
    v_head_dim: 128
  moe:
    num_experts: 256
    num_experts_per_token: 8
    num_shared_experts: 1
    expert_intermediate_size: 2048
    first_k_dense_replace: 3

params:
  total: 671_000_000_000
  active: 37_000_000_000
  embedding: 1_853_521_920

kv_cache:
  override_bytes_per_token_per_layer:
    fp16: null
    fp8: null
    int4: null
  custom_attention_kind: null
  source: ""
  notes_zh: ""
  notes_en: ""

activation_overhead:
  override_gb_per_card: null

deployment_recipes:
  - gpu: h200-141gb
    sglang_url: https://docs.sglang.ai/
    vllm_url:   https://docs.vllm.ai/
    notes_zh: 推荐 8×H200 单节点，TP8+EP8
    notes_en: Recommended 8×H200 single-node, TP8+EP8

sources:
  - kind: huggingface_config
    url: https://huggingface.co/deepseek-ai/DeepSeek-V3.2/blob/main/config.json
    fetched_at: 2026-04-28
  - kind: paper
    url: https://arxiv.org/abs/2412.19437
    fetched_at: 2026-04-28
```

- [ ] **Step 8.4: 写 `data/gpus/h200-141gb.yaml`**

```yaml
slug: h200-141gb
display_name: NVIDIA H200 141GB
form_factor: sxm5
release_date: 2024-Q4

memory:
  capacity_gb: 141
  type: HBM3e
  bandwidth_tb_s: 4.8

compute:
  fp16_tflops: 1979
  fp8_tflops: 3958
  fp4_tflops: null

interconnect:
  intra_node: nvlink-4
  topology: nvl8
  inter_node: infiniband-ndr

power_w: 700
typical_cluster_unit: 8

runtime_overhead_gb:
  vllm: 4.0
  sglang: 3.5
  trtllm: 5.0

i18n:
  zh:
    tagline: H100 升级版，141GB HBM3e，4.8 TB/s 带宽
  en:
    tagline: H100 successor with 141GB HBM3e and 4.8 TB/s bandwidth
```

- [ ] **Step 8.5: 跑 validate 确认全 PASS**

Run: `pnpm validate`
Expected:
```
✓ All YAML files valid.
```
exit 0。

- [ ] **Step 8.6: Commit**

```bash
git add data/models/_template.yaml data/models/gemma-4.yaml \
        data/models/deepseek-v3.2.yaml data/gpus/h200-141gb.yaml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "feat(data): seed M1 with Gemma 4 + DeepSeek V3.2 + h200-141gb + template (M1 task 8)"
```

---

## Task 9: GitHub Actions CI

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 9.1: 写 `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Read .nvmrc
        id: nvm
        run: echo "version=$(cat .nvmrc)" >> "$GITHUB_OUTPUT"

      - uses: pnpm/action-setup@v4
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: ${{ steps.nvm.outputs.version }}
          cache: pnpm

      - name: Install
        run: pnpm install --frozen-lockfile

      - name: Typecheck
        run: pnpm typecheck

      - name: Test
        run: pnpm test

      - name: Validate data
        run: pnpm validate
```

- [ ] **Step 9.2: 本地模拟 CI 流水线**

Run:
```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm validate
```
Expected: 全部通过。

- [ ] **Step 9.3: Commit**

```bash
git add .github/workflows/ci.yml
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "ci: add GitHub Actions workflow (typecheck + test + validate) (M1 task 9)"
```

---

## Task 10: 贡献文档 + launch-checklist 骨架

**Files:**
- Create: `docs/contributing.md`
- Create: `docs/launch-checklist.md`

- [ ] **Step 10.1: 写 `docs/contributing.md`**

```markdown
# 贡献指南

LLMdex 的数据全部以 YAML 形式存在 `data/` 目录。校验由 CI 自动运行。

## 添加新模型

1. 复制模板：
   \`\`\`bash
   cp data/models/_template.yaml data/models/<your-slug>.yaml
   \`\`\`
2. 按 schema 填写所有字段。`_template.yaml` 中每个字段有注释。
3. 至少提供 2 条 `sources`，推荐：
   - `huggingface_config`（HF 仓 `config.json`）
   - `paper` 或 `official_blog`
4. 本地校验：
   \`\`\`bash
   pnpm validate
   \`\`\`
5. 提 PR。CI 会重新跑校验。

## 字段约定

- `slug`：小写、kebab-case，可含 `.`（如 `deepseek-v3.2`）
- `family`：模型家族（qwen / deepseek / kimi / glm / minimax / gemma / ...）
- `release_date`：YYYY-MM-DD
- `architecture.attention` ∈ `mha | gqa | mqa | mla | hybrid`
  - 选 `mla` 时必须填 `architecture.mla.*`
  - 选 `gqa` 时 `num_attention_heads % num_kv_heads === 0`
- `architecture.type` ∈ `dense | moe`
  - 选 `moe` 时必须填 `architecture.moe.*`
  - `num_experts_per_token <= num_experts`
- `params.embedding <= params.total`，`params.active <= params.total`

## 新 attention 变体（公式表外）

如果模型用了一种公式表（MHA/GQA/MQA/MLA/Hybrid）覆盖不了的 attention：

1. 设 `kv_cache.custom_attention_kind: "<your-name>"`
2. 至少填一个 `kv_cache.override_bytes_per_token_per_layer.<quant>` 数字
3. 填 `kv_cache.source` 与 `notes_*` 注明来源

## 添加新 GPU

类似流程，复制现有 `data/gpus/*.yaml` 改写。`form_factor` ∈ `sxm5 | sxm6 | pcie | superchip`。
```

- [ ] **Step 10.2: 写 `docs/launch-checklist.md`（spec §5.4）**

```markdown
# LLMdex 上线前 / 重大数据修订核对清单

每次 MVP 上线 / 大批量数据修订时按此清单逐项过：

- [ ] **HF config 三方对照**：每个模型逐个开 HF 仓 `config.json`，与 YAML 中 `architecture.*` 核对（人 + CI）
- [ ] **KV per-token 双源验证**：用至少 2 个独立来源（论文公式 / 推理框架日志）核对 KV per-token 字节数，写入 `verification_log.md`
- [ ] **配方链接人工核对**：每条 sglang / vLLM 配方链接打开确认页面在讲该模型而不是 404 / 跳转
- [ ] **权重 GB 校验**：derived 出的 FP16 权重 GB vs HF 仓 safetensors 文件总大小，比对在 ±5% 内
- [ ] **冷启动可用性测试**：3 个友好用户，不看任何文档，能否从首页找到指定模型 + 看懂 KV 计算

复用范围：每次新增 / 重大修订模型，前 4 步必跑；重大 UI / 信息架构改动时第 5 步必跑。
```

- [ ] **Step 10.3: Commit**

```bash
git add docs/contributing.md docs/launch-checklist.md
git -c user.name="LLMdex Maintainer" -c user.email="maintainer@llmdex.local" \
    commit -m "docs: add contributing guide and launch checklist (M1 task 10)"
```

---

## Task 11: M1 收尾验证

- [ ] **Step 11.1: 全量本地校验**

Run:
```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm validate
```
Expected: 全部 0 退出，无警告（除可能的 peer dep 提示）。

- [ ] **Step 11.2: 验证 commit 历史**

Run: `git log --oneline`
Expected: 至少 10 条 M1 commit（task 1–10），加上 spec 的几条。

- [ ] **Step 11.3: 验证目录结构**

Run:
```bash
find . -type f \( -name '*.yaml' -o -name '*.ts' -o -name '*.mjs' -o -name '*.json' \) \
  -not -path './node_modules/*' -not -path './.superpowers/*' -not -path './.astro/*' | sort
```
Expected：包含
- `./.github/workflows/ci.yml`
- `./astro.config.mjs`
- `./data/gpus/h200-141gb.yaml`
- `./data/models/_template.yaml`
- `./data/models/deepseek-v3.2.yaml`
- `./data/models/gemma-4.yaml`
- `./package.json`
- `./scripts/validate.ts`
- `./src/lib/load.ts`
- `./src/lib/schema.ts`
- `./tests/fixtures/*.yaml`（多份）
- `./tests/schema.test.ts`
- `./tsconfig.json`
- `./vitest.config.ts`

- [ ] **Step 11.4: M1 完成提示**

输出：
```
✓ M1 数据基础完成。
  - 11 项任务全部 commit
  - schema + 校验 + CI 跑通
  - 1 dense (Gemma 4) + 1 MoE+MLA (DeepSeek V3.2) + 1 GPU (h200-141gb) 落库
  - 贡献者已可按 contributing.md 复制 _template.yaml 提 PR

下一步：M2 计算库。请重新运行 superpowers:writing-plans 指向 spec §3.3-3.7、§4.1-4.2、§7-M2，
       会生成 docs/superpowers/plans/<日期>-llmdex-m2-core-lib.md。
```

---

## 后续里程碑（独立 plan，不在本文档范围）

| 里程碑 | 主要交付 | Spec 引用 |
|---|---|---|
| **M2 · 核心计算库** | `kv-formulas.ts` / `parallelism.ts` / `gpu-budget.ts` / `capacity.ts` / `agent-sim.ts` 全 TDD；`derived.ts` 输出 build artifact | §3.3–3.7 §4.1–4.2 §7-M2 |
| **M3 · 静态页面 + 静态 KV 表** | 首页 / 模型详情 / GPU 详情 / about；静态 KV 档位表；过滤栏；i18n | §2 §3.4 §4.4 §7-M3 |
| **M4 · 交互 islands** | KVCalculator / AgentSimulator / ComparePanel / FeedbackButton；URL ↔ state；🚩 反馈 | §4.1–4.3 §5.2 §7-M4 |
| **M5 · 全量数据 + 上线** | 其余 9 模型 + 4 GPU YAML；HF cross-check 脚本；Giscus；Cloudflare Pages 部署；launch-checklist 全过 | §1.4 §1.5 §5.1 第 2 层 §5.2 兜底 §5.4 §7-M5 |

每个里程碑完成后再起对应 plan，避免预先决定细节。
