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
