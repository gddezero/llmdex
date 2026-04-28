import type { Model, QuantLevel, AttentionKind } from './schema';
import { bytesPerElem } from './quant';

type Architecture = Model['architecture'];

export function kvBytesPerTokenPerLayer(arch: Architecture, quant: QuantLevel): number {
  const bpe = bytesPerElem(quant);
  switch (arch.attention) {
    case 'mha':
      return 2 * arch.num_attention_heads * arch.head_dim * bpe;
    case 'gqa':
      return 2 * arch.num_kv_heads * arch.head_dim * bpe;
    case 'mqa':
      return 2 * 1 * arch.head_dim * bpe;
    case 'mla': {
      if (!arch.mla) {
        throw new Error('kvBytesPerTokenPerLayer: mla subsection missing for attention=mla');
      }
      return (arch.mla.kv_lora_rank + arch.mla.qk_rope_head_dim) * bpe;
    }
    case 'hybrid':
      // MVP approximation: treat hybrid as GQA-equivalent (upper bound, ignores sliding-window discount)
      return 2 * arch.num_kv_heads * arch.head_dim * bpe;
    default: {
      const _exhaustive: never = arch.attention;
      throw new Error(`unknown attention: ${_exhaustive as string}`);
    }
  }
}

export interface KvFormulaResult {
  bytes_per_token_per_layer: number;
  source: 'formula' | 'override' | 'custom';
  attention: AttentionKind | 'custom';
  notes?: string;
}

export function kvPerTokenPerLayer(model: Model, quant: QuantLevel): KvFormulaResult {
  const override = model.kv_cache.override_bytes_per_token_per_layer[quant];
  const customKind = model.kv_cache.custom_attention_kind;

  if (customKind != null) {
    if (override == null) {
      throw new Error(
        `kvPerTokenPerLayer: custom_attention_kind="${customKind}" requires override_bytes_per_token_per_layer.${quant}`,
      );
    }
    return {
      bytes_per_token_per_layer: override,
      source: 'custom',
      attention: 'custom',
      notes: model.kv_cache.notes_en || undefined,
    };
  }

  if (override != null) {
    return {
      bytes_per_token_per_layer: override,
      source: 'override',
      attention: model.architecture.attention,
      notes: model.kv_cache.notes_en || undefined,
    };
  }

  return {
    bytes_per_token_per_layer: kvBytesPerTokenPerLayer(model.architecture, quant),
    source: 'formula',
    attention: model.architecture.attention,
  };
}
