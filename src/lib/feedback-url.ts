export type FeedbackKind = 'data-correction' | 'recipe-stale' | 'formula-mismatch' | 'dead-link';

export interface FeedbackContext {
  kind: FeedbackKind;
  model_slug?: string;
  gpu_slug?: string;
  section: string;
  current_value?: string;
  current_url: string;
  notes?: string;
}

export interface FeedbackUrlOptions {
  repo: string;
}

const DEFAULT_REPO = 'llmdex/llmdex';

function buildBody(ctx: FeedbackContext): string {
  const lines: string[] = [];
  lines.push(`**Section:** ${ctx.section}`);
  if (ctx.model_slug) lines.push(`**Model:** \`${ctx.model_slug}\``);
  if (ctx.gpu_slug) lines.push(`**GPU:** \`${ctx.gpu_slug}\``);
  if (ctx.current_value) lines.push(`**Current value:** ${ctx.current_value}`);
  lines.push(`**Page:** ${ctx.current_url}`);
  if (ctx.notes) lines.push('', '---', '', '**Notes:**', ctx.notes);
  return lines.join('\n');
}

function buildTitle(ctx: FeedbackContext): string {
  const subject = ctx.model_slug ?? ctx.gpu_slug ?? 'site';
  return `[${ctx.kind}] ${subject}: ${ctx.section}`;
}

export function buildIssueUrl(ctx: FeedbackContext, opts?: FeedbackUrlOptions): string {
  const repo = opts?.repo ?? DEFAULT_REPO;
  const url = new URL(`https://github.com/${repo}/issues/new`);
  url.searchParams.set('labels', ctx.kind);
  url.searchParams.set('title', buildTitle(ctx));
  url.searchParams.set('body', buildBody(ctx));
  return url.toString();
}
