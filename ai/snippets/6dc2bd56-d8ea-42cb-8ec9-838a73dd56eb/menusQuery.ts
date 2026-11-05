export function parseIncludeUndeployedModels(raw: unknown): boolean {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (
    typeof value === 'string' && ['1', 'true', 'yes'].includes(value.toLowerCase())
  );
}

/**
 * ホスト名から ARM 用の resourceGroup / account を解決する。
 *
 * - `{prefix}-aoai-{region}.openai.azure.com`
 *   - `aiplatform-{NNNN}` → RG `narekomu-aichatbot-{NNNN}`（実体の RG）
 *   - それ以外 → RG = prefix
 * - `narekomu-aiplatform-{NNNN}-{region}.openai.azure.com`（0000 第2・`-aoai-` 無し）
 *   → RG `narekomu-aichatbot-{NNNN}` / account = ホスト名全体
 */
export function parseAzureOpenAiEndpointMatch(endpoint: string): {
  resourceGroupName: string;
  accountName: string;
} | null {
  const normalized = endpoint.replace(/\/$/, '');

  const legacy = normalized.match(
    /^https:\/\/(narekomu-aiplatform-(\d{4})-[^.]+)\.openai\.azure\.com$/,
  );
  if (legacy) {
    return {
      resourceGroupName: `narekomu-aichatbot-${legacy[2]}`,
      accountName: legacy[1],
    };
  }

  const match = normalized.match(/^https:\/\/(.+?)-aoai-([^.]+)\.openai\.azure\.com/);
  if (!match) {
    return null;
  }
  const prefix = match[1];
  const accountName = `${prefix}-aoai-${match[2]}`;
  const aiplatformRg = prefix.match(/^aiplatform-(\d{4})$/);
  const resourceGroupName = aiplatformRg
    ? `narekomu-aichatbot-${aiplatformRg[1]}`
    : prefix;
  return {
    resourceGroupName,
    accountName,
  };
}
