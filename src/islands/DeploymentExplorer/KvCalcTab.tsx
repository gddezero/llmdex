import * as React from 'react';
import type { Model, GPU } from '../../lib/schema';
import type { ExplorerState } from '../../lib/calc-presets';
import type { ParallelismIssue } from '../../lib/parallelism';
import { kvPerTokenPerLayer } from '../../lib/kv-formulas';
import { validateParallelism } from '../../lib/parallelism';
import { computeBudget, translateCapacity, type BudgetBreakdown, type CapacityScenario } from '../../lib/gpu-budget';
import { formatBytes } from '../../lib/format';

interface Props {
  model: Model;
  gpu: GPU;
  state: ExplorerState;
  i18n: Record<string, string>;
}

function fmtTok(n: number, template: string): string {
  if (n <= 0) return template.replace('{n}', '0');
  return template.replace('{n}', n.toLocaleString());
}

export function KvCalcTab({ model, gpu, state, i18n }: Props): React.ReactElement {
  const issues: ParallelismIssue[] = validateParallelism(model, {
    num_cards: state.num_cards, TP: state.TP, EP: state.EP, DP: state.DP,
  });

  const perLayer = kvPerTokenPerLayer(model, state.kv_quant).bytes_per_token_per_layer;
  const perTokenAllLayers = perLayer * model.architecture.num_layers;

  let budget: BudgetBreakdown | null = null;
  let capacity: CapacityScenario[] | null = null;
  let runtimeError: string | null = null;
  try {
    budget = computeBudget({
      model, gpu,
      plan: { num_cards: state.num_cards, TP: state.TP, EP: state.EP, DP: state.DP },
      weightQuant: state.weight_quant,
      framework: state.framework,
      memUtil: state.mem_util,
    });
    capacity = translateCapacity(budget, perTokenAllLayers);
  } catch (err) {
    runtimeError = err instanceof Error ? err.message : String(err);
  }

  return (
    <div className="space-y-4">
      <div className="text-sm">
        {issues.length === 0 ? (
          <span className="text-[var(--color-accent)]">{i18n.explorer_constraints_ok}</span>
        ) : (
          <details className="callout">
            <summary>{(i18n.explorer_constraints_violations ?? '{n}').replace('{n}', String(issues.length))}</summary>
            <ul className="list-disc list-inside mt-2">
              {issues.map((it: ParallelismIssue, idx: number) => <li key={idx} className="text-xs">{it.message}</li>)}
            </ul>
          </details>
        )}
      </div>

      {runtimeError && <div className="callout text-xs">{runtimeError}</div>}

      {budget && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card p-3">
            <h4 className="text-sm font-semibold mb-2">Per-card</h4>
            <table className="w-full text-xs font-mono">
              <tbody>
                <tr><td className="muted">{i18n.explorer_budget_total}</td><td className="text-right">{formatBytes(budget.per_card_total_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_after_util}</td><td className="text-right">{formatBytes(budget.per_card_after_util_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_weight}</td><td className="text-right">{formatBytes(budget.per_card_weight_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_runtime}</td><td className="text-right">{formatBytes(budget.per_card_runtime_overhead_bytes)}</td></tr>
                <tr><td className="muted">{i18n.explorer_budget_activation}</td><td className="text-right">{formatBytes(budget.per_card_activation_overhead_bytes)}</td></tr>
                <tr className="font-semibold border-t" style={{ borderColor: 'var(--color-border)' }}>
                  <td>{i18n.explorer_budget_kv}</td>
                  <td className="text-right">{budget.fits ? formatBytes(budget.per_card_kv_budget_bytes) : i18n.explorer_oom}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card p-3">
            <h4 className="text-sm font-semibold mb-2">{i18n.explorer_cluster_kv}</h4>
            <p className="text-2xl font-mono mb-3">{formatBytes(budget.cluster_kv_total_bytes)}</p>
            {capacity && (
              <ul className="text-xs space-y-1">
                {capacity.map((c: CapacityScenario) => (
                  <li key={c.label}>
                    <span className="muted">{i18n[`explorer_capacity_label_${c.label}`]}: </span>
                    <span className="font-mono">{fmtTok(c.context_per_session, i18n.explorer_capacity_value ?? '{n}')}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
