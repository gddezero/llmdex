import * as React from 'react';
import { useEffect, useState } from 'react';

const FAMILIES = ['qwen', 'deepseek', 'kimi', 'glm', 'minimax', 'gemma'] as const;
const PARAMS_BUCKETS = ['lt_10b', '10_100b', '100_500b', '500b_plus'] as const;
const ATTENTIONS = ['mha', 'gqa', 'mqa', 'mla', 'hybrid'] as const;
const CONTEXTS = ['32k', '128k', '1m'] as const;

interface Props {
  i18n: {
    search: string;
    family: string;
    params: string;
    attention: string;
    moe: string;
    context: string;
    clear: string;
    countTemplate: string;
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

export default function FilterBar(props: Props): React.ReactElement {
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
        key={`${String(key)}-${value}`}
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
