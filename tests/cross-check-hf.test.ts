import { describe, it, expect } from 'vitest';
import { compareConfigs, type CrossCheckIssue } from '../scripts/cross-check-hf';
import type { Model } from '../src/lib/schema';

function makeModel(overrides: Partial<Model['architecture']> = {}): Model {
  return {
    slug: 'test', family: 't', display_name: 'T', release_date: '2026-01-01',
    license: 'mit', hf_repo: 'org/repo', homepage: '',
    i18n: { zh: { tagline: 'a' }, en: { tagline: 'b' } },
    external_links: { raschka_gallery: '', hf_blog: '', paper: '' },
    architecture: {
      type: 'dense', attention: 'gqa',
      num_layers: 32, hidden_size: 4096, intermediate_size: 14336,
      num_attention_heads: 32, num_kv_heads: 8, head_dim: 128,
      vocab_size: 128256, max_position_embeddings: 131072, tie_word_embeddings: false,
      ...overrides,
    },
    params: { total: 8000000000, active: 8000000000, embedding: 1000 },
    kv_cache: { override_bytes_per_token_per_layer: { fp16: null, fp8: null, int4: null }, custom_attention_kind: null, source: '', notes_zh: '', notes_en: '' },
    activation_overhead: { override_gb_per_card: null },
    deployment_recipes: [],
    sources: [{ kind: 'huggingface_config', url: 'https://x', fetched_at: '2026-01-01' }],
  };
}

describe('compareConfigs', () => {
  it('returns no issues when all fields match', () => {
    const model = makeModel();
    const hfConfig = {
      num_hidden_layers: 32,
      hidden_size: 4096,
      num_attention_heads: 32,
      num_key_value_heads: 8,
      vocab_size: 128256,
    };
    const issues = compareConfigs(model, hfConfig);
    expect(issues).toEqual([]);
  });

  it('flags num_hidden_layers mismatch', () => {
    const model = makeModel();
    const hfConfig = { num_hidden_layers: 64, hidden_size: 4096, num_attention_heads: 32, num_key_value_heads: 8, vocab_size: 128256 };
    const issues = compareConfigs(model, hfConfig);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0]!.field).toBe('num_layers');
    expect(issues[0]!.yaml_value).toBe(32);
    expect(issues[0]!.hf_value).toBe(64);
  });

  it('flags vocab_size mismatch', () => {
    const model = makeModel();
    const hfConfig = { num_hidden_layers: 32, hidden_size: 4096, num_attention_heads: 32, num_key_value_heads: 8, vocab_size: 200000 };
    const issues = compareConfigs(model, hfConfig);
    expect(issues.find((i: CrossCheckIssue) => i.field === 'vocab_size')).toBeDefined();
  });

  it('skips field when HF config omits it', () => {
    const model = makeModel();
    const hfConfig = { num_hidden_layers: 32, hidden_size: 4096, num_attention_heads: 32, vocab_size: 128256 };
    const issues = compareConfigs(model, hfConfig);
    expect(issues).toEqual([]);
  });

  it('handles num_kv_heads == num_attention_heads on MHA (HF often omits num_key_value_heads)', () => {
    const model = makeModel({ attention: 'mha', num_kv_heads: 32 });
    const hfConfig = { num_hidden_layers: 32, hidden_size: 4096, num_attention_heads: 32, vocab_size: 128256 };
    const issues = compareConfigs(model, hfConfig);
    expect(issues).toEqual([]);
  });
});
