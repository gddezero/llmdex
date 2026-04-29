import * as React from 'react';
import type { GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';

interface Props {
  state: ExplorerState;
  gpus: GPU[];
  i18n: Record<string, string>;
  onChange: (patch: Partial<ExplorerState>) => void;
}

export function SharedControls({ state, gpus, i18n, onChange }: Props): React.ReactElement {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_gpu}</span>
        <select
          value={state.gpu_slug}
          onChange={(e) => onChange({ gpu_slug: e.target.value })}
          className="card px-2 py-1"
        >
          {gpus.map((g) => (
            <option key={g.slug} value={g.slug}>{g.display_name}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_num_cards}</span>
        <input
          type="number" min={1} value={state.num_cards}
          onChange={(e) => onChange({ num_cards: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_tp}</span>
        <input type="number" min={1} value={state.TP}
          onChange={(e) => onChange({ TP: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_ep}</span>
        <input type="number" min={1} value={state.EP}
          onChange={(e) => onChange({ EP: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_dp}</span>
        <input type="number" min={1} value={state.DP}
          onChange={(e) => onChange({ DP: Math.max(1, Number(e.target.value) || 1) })}
          className="card px-2 py-1"
        />
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_weight_quant}</span>
        <select value={state.weight_quant} onChange={(e) => onChange({ weight_quant: e.target.value as ExplorerState['weight_quant'] })} className="card px-2 py-1">
          <option value="fp16">FP16</option>
          <option value="fp8">FP8</option>
          <option value="int4">INT4</option>
        </select>
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_kv_quant}</span>
        <select value={state.kv_quant} onChange={(e) => onChange({ kv_quant: e.target.value as ExplorerState['kv_quant'] })} className="card px-2 py-1">
          <option value="fp16">FP16</option>
          <option value="fp8">FP8</option>
          <option value="int4">INT4</option>
        </select>
      </label>
      <label className="flex flex-col">
        <span className="muted text-xs">{i18n.explorer_framework}</span>
        <select value={state.framework} onChange={(e) => onChange({ framework: e.target.value as ExplorerState['framework'] })} className="card px-2 py-1">
          <option value="vllm">vLLM</option>
          <option value="sglang">SGLang</option>
          <option value="trtllm">TRT-LLM</option>
        </select>
      </label>
      <label className="flex flex-col col-span-2">
        <span className="muted text-xs">{i18n.explorer_mem_util}: {state.mem_util.toFixed(2)}</span>
        <input type="range" min={0.5} max={0.98} step={0.01} value={state.mem_util}
          onChange={(e) => onChange({ mem_util: Number(e.target.value) })}
        />
      </label>
    </div>
  );
}
