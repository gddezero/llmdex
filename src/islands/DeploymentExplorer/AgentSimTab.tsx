import * as React from 'react';
import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import { kvPerTokenPerLayer } from '../../lib/kv-formulas';
import { simulateAgent } from '../../lib/agent-sim';
import { computeBudget } from '../../lib/gpu-budget';
import { formatBytes } from '../../lib/format';

interface Props {
  model: Model;
  gpu: GPU;
  state: ExplorerState;
  i18n: Record<string, string>;
  onChange: (patch: Partial<ExplorerState>) => void;
}

export function AgentSimTab({ model, gpu, state, i18n, onChange }: Props): React.ReactElement {
  const perLayer = kvPerTokenPerLayer(model, state.kv_quant).bytes_per_token_per_layer;
  const perTokenAllLayers = perLayer * model.architecture.num_layers;

  const result = useMemo(() => simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: state.prefix_hit,
    concurrentSessions: state.concurrent,
  }), [perTokenAllLayers, state.rounds, state.in_per, state.out_per, state.prefix_hit, state.concurrent]);

  let perCardKvBudget = 0;
  let fits = false;
  try {
    const budget = computeBudget({
      model, gpu,
      plan: { num_cards: state.num_cards, TP: state.TP, EP: state.EP, DP: state.DP },
      weightQuant: state.weight_quant,
      framework: state.framework,
      memUtil: state.mem_util,
    });
    perCardKvBudget = budget.per_card_kv_budget_bytes;
    fits = result.final_total_kv_bytes <= budget.cluster_kv_total_bytes;
  } catch {
    /* swallow constraint errors; KV calc tab shows them */
  }

  const noPrefixResult = useMemo(() => simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: 0,
    concurrentSessions: state.concurrent,
  }), [perTokenAllLayers, state.rounds, state.in_per, state.out_per, state.concurrent]);

  const singleConcurrentResult = useMemo(() => simulateAgent({
    perTokenKvBytes: perTokenAllLayers,
    rounds: state.rounds,
    inputTokensPerRound: state.in_per,
    outputTokensPerRound: state.out_per,
    prefixCacheHitRate: state.prefix_hit,
    concurrentSessions: 1,
  }), [perTokenAllLayers, state.rounds, state.in_per, state.out_per, state.prefix_hit]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_rounds}: {state.rounds}</span>
          <input type="range" min={1} max={50} step={1} value={state.rounds}
            onChange={(e) => onChange({ rounds: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_in_per}: {state.in_per}</span>
          <input type="range" min={10} max={5000} step={10} value={state.in_per}
            onChange={(e) => onChange({ in_per: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_out_per}: {state.out_per}</span>
          <input type="range" min={10} max={5000} step={10} value={state.out_per}
            onChange={(e) => onChange({ out_per: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_prefix_hit}: {(state.prefix_hit * 100).toFixed(0)}%</span>
          <input type="range" min={0} max={1} step={0.01} value={state.prefix_hit}
            onChange={(e) => onChange({ prefix_hit: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col">
          <span className="muted text-xs">{i18n.agent_concurrent}: {state.concurrent}</span>
          <input type="range" min={1} max={1024} step={1} value={state.concurrent}
            onChange={(e) => onChange({ concurrent: Number(e.target.value) })}
          />
        </label>
      </div>

      <div className="card p-3">
        <h4 className="text-sm font-semibold mb-2">{i18n.agent_final_kv}</h4>
        <p className="text-2xl font-mono">
          {formatBytes(result.final_total_kv_bytes)}
          {' '}
          {fits ? (
            <span className="text-xs text-[var(--color-accent)]">{i18n.explorer_constraints_ok}</span>
          ) : (
            <span className="text-xs">{i18n.explorer_oom}</span>
          )}
        </p>
        <p className="text-xs muted mt-1">per-card budget: {formatBytes(perCardKvBudget)}</p>
      </div>

      <div className="card p-3">
        <h4 className="text-sm font-semibold mb-2">{i18n.agent_chart_round}</h4>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <LineChart data={result.series} margin={{ top: 8, right: 16, bottom: 8, left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="round" stroke="var(--color-fg-muted)" tick={{ fontSize: 10 }} />
              <YAxis tickFormatter={(v: number) => formatBytes(v).replace(' ', '')} stroke="var(--color-fg-muted)" tick={{ fontSize: 10 }} />
              <Tooltip
                formatter={(v: number, name: string) => [formatBytes(v), name === 'session_kv_bytes' ? i18n.agent_chart_session_kv : i18n.agent_chart_total_kv]}
                labelFormatter={(label: number) => `${i18n.agent_chart_round}: ${label}`}
                contentStyle={{ background: 'var(--color-card-bg)', border: '1px solid var(--color-border)', fontSize: 12 }}
              />
              <Line type="monotone" dataKey="session_kv_bytes" stroke="var(--color-accent)" dot={false} />
              <Line type="monotone" dataKey="total_kv_bytes" stroke="var(--color-warn)" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <ul className="text-xs muted space-y-1">
        <li>{(i18n.agent_oom_compare_prefix_off ?? '{value}').replace('{value}', formatBytes(noPrefixResult.final_total_kv_bytes))}</li>
        <li>{(i18n.agent_oom_compare_concurrent_one ?? '{value}').replace('{value}', formatBytes(singleConcurrentResult.final_total_kv_bytes))}</li>
      </ul>
    </div>
  );
}
