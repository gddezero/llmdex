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
