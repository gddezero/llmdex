import * as React from 'react';
import { lazy, Suspense, useEffect, useState } from 'react';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import { decodeExplorerState, encodeExplorerState } from '../../lib/calc-url';
import { SharedControls } from './SharedControls';
import { PresetChips } from './PresetChips';
import { KvCalcTab } from './KvCalcTab';

// Lazy-load AgentSimTab so recharts (~110 KB gz) ships only when the user opens the Agent tab.
const AgentSimTab = lazy(() => import('./AgentSimTab').then((m) => ({ default: m.AgentSimTab })));

interface Props {
  model: Model;
  gpus: GPU[];
  i18n: Record<string, string>;
  defaultGpuSlug: string;
  defaultNumCards: number;
}

function buildDefaults(p: Props): ExplorerState {
  return {
    gpu_slug: p.defaultGpuSlug,
    num_cards: p.defaultNumCards,
    TP: 1, EP: 1, DP: 1,
    weight_quant: 'fp16',
    kv_quant: 'fp16',
    mem_util: 0.85,
    framework: 'vllm',
    ctx: 4096,
    rounds: 1, in_per: 200, out_per: 800, prefix_hit: 0, concurrent: 1,
    active_tab: 'kv',
  };
}

function readInitialState(props: Props): ExplorerState {
  const defaults = buildDefaults(props);
  if (typeof window === 'undefined') return defaults;
  const url = new URL(window.location.href);
  return decodeExplorerState(url.searchParams, defaults);
}

export default function DeploymentExplorer(props: Props): React.ReactElement {
  const { i18n } = props;
  // Lazy initializer reads URL synchronously on first render — no flash of default state.
  const [state, setState] = useState<ExplorerState>(() => readInitialState(props));

  // Whenever state changes, write to URL (replaceState, no reload)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const params = encodeExplorerState(state, buildDefaults(props));
    history.replaceState(null, '', `${url.pathname}?${params.toString()}`);
  }, [state]);

  const update = (patch: Partial<ExplorerState>): void => setState((prev) => ({ ...prev, ...patch }));
  const replace = (next: ExplorerState): void => setState(next);

  const gpu = props.gpus.find((g) => g.slug === state.gpu_slug);

  return (
    <section className="card p-4 my-6">
      <div className="flex gap-2 mb-3 border-b" style={{ borderColor: 'var(--color-border)' }}>
        <button
          type="button"
          className={'px-3 py-1 text-sm ' + (state.active_tab === 'kv' ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]' : 'muted')}
          onClick={() => update({ active_tab: 'kv' })}
        >
          {i18n.explorer_tab_kv}
        </button>
        <button
          type="button"
          className={'px-3 py-1 text-sm ' + (state.active_tab === 'agent' ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]' : 'muted')}
          onClick={() => update({ active_tab: 'agent' })}
        >
          {i18n.explorer_tab_agent}
        </button>
      </div>

      {gpu && (
        <PresetChips
          model={props.model}
          gpu_typical_cluster_unit={gpu.typical_cluster_unit}
          i18n={i18n}
          state={state}
          onApply={replace}
        />
      )}

      <SharedControls state={state} gpus={props.gpus} i18n={i18n} onChange={update} />

      <div className="mt-4">
        {state.active_tab === 'kv' && gpu && <KvCalcTab model={props.model} gpu={gpu} state={state} i18n={i18n} />}
        {state.active_tab === 'agent' && gpu && (
          <Suspense fallback={<div className="muted text-xs p-2">Loading…</div>}>
            <AgentSimTab model={props.model} gpu={gpu} state={state} i18n={i18n} onChange={update} />
          </Suspense>
        )}
        {!gpu && <div className="callout text-xs">unknown GPU: {state.gpu_slug}</div>}
      </div>
    </section>
  );
}
