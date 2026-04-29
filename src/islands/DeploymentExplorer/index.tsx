import * as React from 'react';
import { useState } from 'react';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import { SharedControls } from './SharedControls';
import { KvCalcTab } from './KvCalcTab';

interface Props {
  model: Model;
  gpus: GPU[];
  i18n: Record<string, string>;
  defaultGpuSlug: string;
  defaultNumCards: number;
}

function buildInitialState(p: Props): ExplorerState {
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

export default function DeploymentExplorer(props: Props): React.ReactElement {
  const { i18n } = props;
  const [state, setState] = useState<ExplorerState>(() => buildInitialState(props));

  const update = (patch: Partial<ExplorerState>): void => setState((prev) => ({ ...prev, ...patch }));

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

      <SharedControls state={state} gpus={props.gpus} i18n={i18n} onChange={update} />

      <div className="mt-4">
        {state.active_tab === 'kv' && (() => {
          const gpu = props.gpus.find((g) => g.slug === state.gpu_slug);
          return gpu ? <KvCalcTab model={props.model} gpu={gpu} state={state} i18n={i18n} /> : <div className="callout text-xs">unknown GPU</div>;
        })()}
        {state.active_tab === 'agent' && <div data-tab="agent" className="muted text-xs">[Agent sim body — Task 9]</div>}
      </div>
    </section>
  );
}
