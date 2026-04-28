export interface AgentSimInput {
  perTokenKvBytes: number;
  rounds: number;
  inputTokensPerRound: number;
  outputTokensPerRound: number;
  prefixCacheHitRate: number;
  concurrentSessions: number;
}

export interface AgentSimSeries {
  round: number;
  cumulative_context_tokens: number;
  session_kv_bytes: number;
  total_kv_bytes: number;
}

export interface AgentSimResult {
  series: AgentSimSeries[];
  final_session_kv_bytes: number;
  final_total_kv_bytes: number;
}

export function simulateAgent(input: AgentSimInput): AgentSimResult {
  if (input.rounds < 1 || !Number.isInteger(input.rounds)) {
    throw new Error('simulateAgent: rounds must be an integer >= 1');
  }
  if (input.prefixCacheHitRate < 0 || input.prefixCacheHitRate > 1) {
    throw new Error('simulateAgent: prefixCacheHitRate must be in [0, 1]');
  }
  if (input.concurrentSessions < 1 || !Number.isInteger(input.concurrentSessions)) {
    throw new Error('simulateAgent: concurrentSessions must be an integer >= 1');
  }

  const perRound = input.inputTokensPerRound + input.outputTokensPerRound;
  const reuse = 1 - input.prefixCacheHitRate;

  const series: AgentSimSeries[] = [];
  let context = 0;
  for (let r = 1; r <= input.rounds; r++) {
    context = reuse * context + perRound;
    const sessionKv = context * input.perTokenKvBytes;
    series.push({
      round: r,
      cumulative_context_tokens: context,
      session_kv_bytes: sessionKv,
      total_kv_bytes: sessionKv * input.concurrentSessions,
    });
  }

  const last = series[series.length - 1]!;
  return {
    series,
    final_session_kv_bytes: last.session_kv_bytes,
    final_total_kv_bytes: last.total_kv_bytes,
  };
}
