import type { Model, QuantLevel } from './schema';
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
