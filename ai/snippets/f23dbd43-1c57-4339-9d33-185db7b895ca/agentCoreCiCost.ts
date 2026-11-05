/** Azure Code Interpreter フラット料金（USD）— backend chatCost と同一 */
export const CODE_INTERPRETER_FLAT_USD = 0.033;

/** Bedrock AgentCore CI: 2 vCPU + 4 GB みなし秒単価（USD） */
export const AGENTCORE_CI_RATE_USD_PER_SEC = 0.0000602;

/** Bedrock AgentCore CI: 回答後15分・4GB idle 固定（USD） */
export const AGENTCORE_CI_POST_SESSION_MEMORY_USD = 0.00945;

/** Bedrock AgentCore CI: 課金秒上限（backend と同一・既定 TTL） */
export const AGENTCORE_CI_MAX_SESSION_SECONDS = 900;

export function normalizeAgentCoreCiSessionSeconds(
  sessionSeconds: number,
  maxSessionSeconds: number = AGENTCORE_CI_MAX_SESSION_SECONDS,
): number {
  if (!Number.isFinite(sessionSeconds) || sessionSeconds <= 0) {
    return 0;
  }
  const max =
    Number.isFinite(maxSessionSeconds) && maxSessionSeconds > 0
      ? maxSessionSeconds
      : AGENTCORE_CI_MAX_SESSION_SECONDS;
  return Math.min(max, Math.max(1, Math.ceil(sessionSeconds)));
}

/** Bedrock AgentCore CI 時間ベース料金（raw USD） */
export function computeAgentCoreCiFeeUsd(sessionSeconds: number): number {
  const t = normalizeAgentCoreCiSessionSeconds(sessionSeconds);
  if (t <= 0) {
    return 0;
  }
  return t * AGENTCORE_CI_RATE_USD_PER_SEC + AGENTCORE_CI_POST_SESSION_MEMORY_USD;
}

/**
 * コード実行のユーザー向け加算。
 * Bedrock で正のセッション秒があれば時間式、秒未取得時はフラット（表示欠落を防ぐ）。
 */
export function resolveCodeInterpreterFeeUsd(params: {
  modelType: 'azure' | 'bedrock' | null;
  agentCoreCiSessionSeconds?: number | null;
}): number {
  if (params.modelType === 'bedrock') {
    if (
      params.agentCoreCiSessionSeconds != null &&
      Number.isFinite(params.agentCoreCiSessionSeconds) &&
      params.agentCoreCiSessionSeconds > 0
    ) {
      return computeAgentCoreCiFeeUsd(params.agentCoreCiSessionSeconds);
    }
    // SSE 欠落・ローリング不整合時はフラットで過少表示を避ける
    return CODE_INTERPRETER_FLAT_USD;
  }
  return CODE_INTERPRETER_FLAT_USD;
}
