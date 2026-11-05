import { AGENTCORE_CI_MAX_SESSION_SECONDS } from './agentCoreCiCost';

/** Azure Code Interpreter コンテナ成果物（cfile_*）の UI 期限（分） */
export const AZURE_CI_ARTIFACT_TTL_MINUTES = 20;

/** Bedrock AgentCore CI 成果物の既定 TTL（秒）— backend 既定と同一。メタ欠落時のフォールバック */
export const AGENTCORE_CI_ARTIFACT_DEFAULT_TTL_SECONDS = AGENTCORE_CI_MAX_SESSION_SECONDS;

export const AZURE_CI_ARTIFACT_EXPIRY_MESSAGE =
  '20分経過するとコンテナが削除されるため、このファイルはダウンロードできません。再度作成を依頼するか、回答を再生成してください。';

export type CodeInterpreterArtifactExpiryInput = {
  fileId: string | null | undefined;
  /** 回答時刻（Azure cfile_、および acfile_ のメタ欠落フォールバック） */
  timestamp: string | null | undefined;
  now?: number;
  /** AgentCore セッション Start（ms）。acfile_* ではこちらを優先 */
  sessionCreatedAt?: number | null;
  /** backend の実際の sessionTimeoutSeconds（env 延長を反映） */
  sessionTimeoutSeconds?: number | null;
};

/** AgentCore 絶対寿命に使う TTL 秒（不正値は既定 900 にフォールバック、1〜28800 にクランプ） */
export function resolveAgentCoreArtifactTtlSeconds(
  sessionTimeoutSeconds?: number | null,
): number {
  if (
    typeof sessionTimeoutSeconds === 'number' &&
    Number.isFinite(sessionTimeoutSeconds) &&
    sessionTimeoutSeconds > 0
  ) {
    return Math.min(28800, Math.max(1, Math.floor(sessionTimeoutSeconds)));
  }
  return AGENTCORE_CI_ARTIFACT_DEFAULT_TTL_SECONDS;
}

export function buildAgentCoreArtifactExpiryMessage(sessionTimeoutSeconds?: number | null): string {
  const minutes = Math.max(1, Math.floor(resolveAgentCoreArtifactTtlSeconds(sessionTimeoutSeconds) / 60));
  return `${minutes}分経過するとコード実行セッションが終了するため、このファイルはダウンロードできません。再度作成を依頼するか、回答を再生成してください。`;
}

/**
 * CI 成果物 DL を UI 上無効化すべきか。
 * - cfile_*: 回答 timestamp から 20 分（コンテナ idle 近似）
 * - acfile_*: sessionCreatedAt + sessionTimeoutSeconds の絶対寿命を優先。
 *   メタ欠落時のみ回答 timestamp + 既定 TTL にフォールバック。
 */
export function isCodeInterpreterArtifactExpired(
  input: CodeInterpreterArtifactExpiryInput,
): boolean {
  const { fileId, timestamp, now = Date.now() } = input;
  if (!fileId) {
    return false;
  }

  if (fileId.startsWith('cfile_')) {
    // Meta missing → treat as expired (BE may already 404; avoid offering a dead DL).
    if (!timestamp) {
      return true;
    }
    const responseTime = new Date(timestamp).getTime();
    if (!Number.isFinite(responseTime)) {
      return true;
    }
    const elapsedMinutes = (now - responseTime) / (1000 * 60);
    return elapsedMinutes >= AZURE_CI_ARTIFACT_TTL_MINUTES;
  }

  if (fileId.startsWith('acfile_')) {
    const ttlSec = resolveAgentCoreArtifactTtlSeconds(input.sessionTimeoutSeconds);
    const createdAt = input.sessionCreatedAt;
    if (typeof createdAt === 'number' && Number.isFinite(createdAt) && createdAt > 0) {
      return now >= createdAt + ttlSec * 1000;
    }
    if (!timestamp) {
      return true;
    }
    const responseTime = new Date(timestamp).getTime();
    if (!Number.isFinite(responseTime)) {
      return true;
    }
    return now >= responseTime + ttlSec * 1000;
  }

  return false;
}

/** 期限切れ時に表示する警告文言。対象外 ID は null。 */
export function getCodeInterpreterArtifactExpiryMessage(
  fileId: string | null | undefined,
  opts?: { sessionTimeoutSeconds?: number | null },
): string | null {
  if (!fileId) {
    return null;
  }
  if (fileId.startsWith('cfile_')) {
    return AZURE_CI_ARTIFACT_EXPIRY_MESSAGE;
  }
  if (fileId.startsWith('acfile_')) {
    return buildAgentCoreArtifactExpiryMessage(opts?.sessionTimeoutSeconds);
  }
  return null;
}
