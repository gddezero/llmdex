import { describe, it, expect } from 'vitest';
import { buildIssueUrl, type FeedbackContext } from '../src/lib/feedback-url';

const baseCtx: FeedbackContext = {
  kind: 'data-correction',
  model_slug: 'deepseek-v3.2',
  section: 'kv-table fp16 row=128k',
  current_value: '3.2 GB',
  current_url: 'https://llmdex.example.com/zh/models/deepseek-v3.2/',
  notes: '',
};

describe('buildIssueUrl', () => {
  it('points to llmdex/llmdex issues/new by default', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    expect(url.host).toBe('github.com');
    expect(url.pathname).toBe('/llmdex/llmdex/issues/new');
  });

  it('uses custom repo when provided', () => {
    const url = new URL(buildIssueUrl(baseCtx, { repo: 'foo/bar' }));
    expect(url.pathname).toBe('/foo/bar/issues/new');
  });

  it('attaches the kind as a label', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    expect(url.searchParams.get('labels')).toBe('data-correction');
  });

  it('builds a descriptive title with model_slug + kind', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    const title = url.searchParams.get('title') ?? '';
    expect(title).toContain('deepseek-v3.2');
    expect(title).toContain('data-correction');
  });

  it('body contains all context fields', () => {
    const url = new URL(buildIssueUrl(baseCtx));
    const body = url.searchParams.get('body') ?? '';
    expect(body).toContain('Section');
    expect(body).toContain('kv-table fp16 row=128k');
    expect(body).toContain('Current value');
    expect(body).toContain('3.2 GB');
    expect(body).toContain('Page');
    expect(body).toContain('https://llmdex.example.com/zh/models/deepseek-v3.2/');
  });

  it('omits empty optional fields from body', () => {
    const minimal: FeedbackContext = {
      kind: 'dead-link',
      section: 'recipe-table row 0 sglang_url',
      current_url: 'https://example.com/',
    };
    const url = new URL(buildIssueUrl(minimal));
    const body = url.searchParams.get('body') ?? '';
    expect(body).not.toContain('Current value');
    expect(body).not.toContain('Notes');
    expect(body).not.toContain('Model');
  });
});
