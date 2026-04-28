import { describe, it, expect } from 'vitest';
import { simulateAgent } from '../src/lib/agent-sim';

describe('simulateAgent', () => {
  it('round 1 context = input + output', () => {
    const r = simulateAgent({
      perTokenKvBytes: 100,
      rounds: 1,
      inputTokensPerRound: 200,
      outputTokensPerRound: 800,
      prefixCacheHitRate: 0,
      concurrentSessions: 1,
    });
    expect(r.series).toHaveLength(1);
    expect(r.series[0]!.cumulative_context_tokens).toBe(1000);
    expect(r.series[0]!.session_kv_bytes).toBe(100_000);
  });

  it('prefix_cache=0 means linear accumulation', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 5,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 0,
      concurrentSessions: 1,
    });
    expect(r.series.map((s: { cumulative_context_tokens: number }) => s.cumulative_context_tokens))
      .toEqual([200, 400, 600, 800, 1000]);
  });

  it('prefix_cache=1.0 means context = input+output every round (full reuse)', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 5,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 1.0,
      concurrentSessions: 1,
    });
    expect(r.series.map((s: { cumulative_context_tokens: number }) => s.cumulative_context_tokens))
      .toEqual([200, 200, 200, 200, 200]);
  });

  it('prefix_cache=0.5 partial discount', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 3,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 0.5,
      concurrentSessions: 1,
    });
    // round 1: 0.5×0 + 200 = 200
    // round 2: 0.5×200 + 200 = 300
    // round 3: 0.5×300 + 200 = 350
    expect(r.series.map((s: { cumulative_context_tokens: number }) => s.cumulative_context_tokens))
      .toEqual([200, 300, 350]);
  });

  it('concurrent_sessions multiplies total_kv', () => {
    const r = simulateAgent({
      perTokenKvBytes: 1,
      rounds: 1,
      inputTokensPerRound: 100,
      outputTokensPerRound: 100,
      prefixCacheHitRate: 0,
      concurrentSessions: 4,
    });
    expect(r.series[0]!.session_kv_bytes).toBe(200);
    expect(r.series[0]!.total_kv_bytes).toBe(800);
    expect(r.final_total_kv_bytes).toBe(800);
  });

  it('rejects rounds < 1', () => {
    expect(() => simulateAgent({
      perTokenKvBytes: 1, rounds: 0, inputTokensPerRound: 1, outputTokensPerRound: 1,
      prefixCacheHitRate: 0, concurrentSessions: 1,
    })).toThrow(/rounds.*>= 1/);
  });

  it('rejects prefix_cache outside [0,1]', () => {
    expect(() => simulateAgent({
      perTokenKvBytes: 1, rounds: 1, inputTokensPerRound: 1, outputTokensPerRound: 1,
      prefixCacheHitRate: 1.5, concurrentSessions: 1,
    })).toThrow(/prefix.*0.*1/i);
  });
});
