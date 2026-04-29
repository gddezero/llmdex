import * as React from 'react';
import type { Model } from '../../lib/schema';
import { PRESET_NAMES, applyPreset, type ExplorerState, type PresetName } from '../../lib/calc-presets';

interface Props {
  model: Model;
  gpu_typical_cluster_unit: number;
  i18n: Record<string, string>;
  state: ExplorerState;
  onApply: (next: ExplorerState) => void;
}

export function PresetChips({ model, gpu_typical_cluster_unit, i18n, state, onApply }: Props): React.ReactElement {
  const presetInput = {
    num_attention_heads: model.architecture.num_attention_heads,
    num_kv_heads: model.architecture.num_kv_heads,
    is_moe: model.architecture.type === 'moe',
    num_experts: model.architecture.moe?.num_experts ?? 0,
    typical_cluster_unit: gpu_typical_cluster_unit,
  };

  const apply = (name: PresetName): void => onApply(applyPreset(name, presetInput, state));

  return (
    <div className="flex gap-2 mb-3 text-xs">
      {PRESET_NAMES.map((name) => (
        <button
          key={name}
          type="button"
          onClick={() => apply(name)}
          className="px-2 py-1 rounded border border-[var(--color-border)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
        >
          {i18n[`explorer_preset_${name}`] ?? name}
        </button>
      ))}
    </div>
  );
}
