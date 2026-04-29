import * as React from 'react';
import { useEffect, useState } from 'react';
import type { Model, GPU } from '../lib/schema';
import { kvPerTokenPerLayer } from '../lib/kv-formulas';
import { totalWeightBytes } from '../lib/weights';
import { formatBytes } from '../lib/format';

interface Props {
  models: Model[];
  gpus: GPU[];
  i18n: Record<string, string>;
}

const MAX = 4;

function readSelected(): string[] {
  if (typeof window === 'undefined') return [];
  const raw = new URL(window.location.href).searchParams.get('models');
  if (!raw) return [];
  return raw.split(',').filter(Boolean).slice(0, MAX);
}

function writeSelected(slugs: string[]): void {
  const url = new URL(window.location.href);
  if (slugs.length === 0) url.searchParams.delete('models');
  else url.searchParams.set('models', slugs.join(','));
  history.replaceState(null, '', `${url.pathname}?${url.searchParams.toString()}`.replace(/\?$/, ''));
}

function minCards(model: Model, gpu: GPU): number {
  const weight = totalWeightBytes(model, 'fp16');
  const usable = (gpu.memory.capacity_gb * (1024 ** 3) * 0.85) - (gpu.runtime_overhead_gb.vllm * (1024 ** 3));
  if (usable <= 0) return Infinity;
  return Math.max(1, Math.ceil(weight / usable));
}

export default function ComparePanel({ models, gpus, i18n }: Props): React.ReactElement {
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => { setSelected(readSelected()); }, []);
  useEffect(() => { writeSelected(selected); }, [selected]);

  const toggle = (slug: string): void => {
    setSelected((prev) => prev.includes(slug)
      ? prev.filter((s) => s !== slug)
      : prev.length >= MAX ? prev : [...prev, slug]);
  };

  const h200 = gpus.find((g) => g.slug === 'h200-141gb');
  const chosen = selected
    .map((slug) => models.find((m) => m.slug === slug))
    .filter((m): m is Model => m != null);

  return (
    <div>
      <div className="mb-4">
        <p className="text-sm muted mb-2">{i18n.compare_pick_models}</p>
        <div className="flex flex-wrap gap-2">
          {models.map((m) => (
            <button
              key={m.slug}
              type="button"
              onClick={() => toggle(m.slug)}
              className={'px-2 py-1 rounded text-xs border ' +
                (selected.includes(m.slug)
                  ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] border-[var(--color-accent)]'
                  : 'border-[var(--color-border)] muted')}
            >
              {m.display_name}
            </button>
          ))}
          {selected.length > 0 && (
            <button type="button" onClick={() => setSelected([])} className="text-xs underline muted ml-2">
              {i18n.compare_clear}
            </button>
          )}
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--color-border)' }}>
                <th className="text-left p-2 muted font-normal">—</th>
                {chosen.map((m) => <th key={m.slug} className="text-left p-2 font-semibold">{m.display_name}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2 muted">{i18n.compare_row_per_token_kv}</td>
                {chosen.map((m) => {
                  const perTok = kvPerTokenPerLayer(m, 'fp16').bytes_per_token_per_layer * m.architecture.num_layers;
                  return <td key={m.slug} className="p-2 font-mono">{formatBytes(perTok)}</td>;
                })}
              </tr>
              <tr>
                <td className="p-2 muted">{i18n.compare_row_kv_at_128k}</td>
                {chosen.map((m) => {
                  const perTok = kvPerTokenPerLayer(m, 'fp16').bytes_per_token_per_layer * m.architecture.num_layers;
                  return <td key={m.slug} className="p-2 font-mono">{formatBytes(perTok * 128_000)}</td>;
                })}
              </tr>
              <tr>
                <td className="p-2 muted">{i18n.compare_row_weight_fp16}</td>
                {chosen.map((m) => <td key={m.slug} className="p-2 font-mono">{formatBytes(totalWeightBytes(m, 'fp16'))}</td>)}
              </tr>
              {h200 && (
                <tr>
                  <td className="p-2 muted">{i18n.compare_row_min_cards_h200}</td>
                  {chosen.map((m) => <td key={m.slug} className="p-2 font-mono">{minCards(m, h200)}</td>)}
                </tr>
              )}
              <tr>
                <td className="p-2 muted">{i18n.compare_row_recipes}</td>
                {chosen.map((m) => (
                  <td key={m.slug} className="p-2 text-xs space-x-2">
                    {m.deployment_recipes.flatMap((r) => [
                      r.sglang_url ? <a key={`${r.gpu}-sg`} href={r.sglang_url} target="_blank" rel="noopener">SGLang ↗</a> : null,
                      r.vllm_url ? <a key={`${r.gpu}-vl`} href={r.vllm_url} target="_blank" rel="noopener">vLLM ↗</a> : null,
                    ]).filter(Boolean)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
