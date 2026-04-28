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

const KvQuantOverride = z.number().positive().nullable();

const KvCacheSchema = z.object({
  override_bytes_per_token_per_layer: z.object({
    fp16: KvQuantOverride,
    fp8: KvQuantOverride,
    int4: KvQuantOverride,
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
    const fkdr = m.architecture.moe.first_k_dense_replace;
    if (fkdr >= m.architecture.num_layers) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['architecture', 'moe', 'first_k_dense_replace'],
        message: `first_k_dense_replace (${fkdr}) must be < num_layers (${m.architecture.num_layers})`,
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

  // GQA: num_attention_heads % num_kv_heads === 0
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
