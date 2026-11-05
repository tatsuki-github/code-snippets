export interface SimpleAiAgentSaveSuccessDialogContent {
  title: string;
  message: string;
}

/**
 * 簡易AIエージェントの保存完了を会話履歴ではなくダイアログで伝えるための文言。
 */
export function getSimpleAiAgentSaveSuccessDialogContent(
  isUpdate: boolean,
  agentName: string
): SimpleAiAgentSaveSuccessDialogContent {
  const trimmed = agentName.trim();
  const name = trimmed.length > 0 ? trimmed : 'エージェント';
  return {
    title: '完了',
    message: isUpdate
      ? `「${name}」の設定を更新しました。引き続きお手伝いします。`
      : `「${name}」を作成しました。どのようなことをお手伝いできますか？`,
  };
}
