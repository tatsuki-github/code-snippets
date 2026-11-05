/**
 * Human-readable labels for Agent Studio API `controller` values.
 * Kept in sync with agent-studio `workspaceServiceLabels.ts` / 請求 API別利用料.
 */
export function getAgentStudioServiceDisplayName(controller: string, url?: string): string {
  if (String(controller).toLowerCase() === 'unknown' && url) {
    const matches = url.match(/^\/api\/([^/]+)/);
    if (matches?.[1]) return matches[1];
  }
  const c = String(controller || '').toLowerCase().trim();
  switch (c) {
    case 'llm':
      return 'LLM';
    case 'image':
      return '画像生成';
    case 'audio':
      return '音声認識';
    case 'tts':
      return '音声合成';
    case 'documents':
      return 'ドキュメント';
    case 'http':
      return 'HTTP';
    case 'scrape':
      return 'スクレイピング';
    case 'web':
      return 'Web検索';
    case 'vectorstore':
      return 'Vector DB';
    case 'workflow-execution':
      return 'ワークフロー実行';
    case 'agent':
      return 'Agent';
    case 'create-workflow':
      return 'WF作成';
    case 'update-workflow':
      return 'WF更新';
    case 'delete-workflow':
      return 'WF削除';
    case 'workspace-management':
      return 'ワークスペース管理';
    default:
      return controller || '';
  }
}
