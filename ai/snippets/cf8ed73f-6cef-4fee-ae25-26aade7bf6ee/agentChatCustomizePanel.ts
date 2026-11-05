export type AgentChatCustomizePanelInput = {
  selectedMenu: string;
  isAgentSelected: boolean;
  isRestricted: boolean;
  isGeneratingResponse: boolean;
  isImageGenerationBlockingCustomize: boolean;
};

export type AgentChatCustomizePanelState = {
  /** 設定パネルを開けるか */
  canOpen: boolean;
  /** 簡易AIエージェント選択中など、表示のみで編集不可 */
  isReadOnly: boolean;
};

/** agent-chat の「AIのカスタマイズ」パネル: 開閉可否と読み取り専用を決める */
export function resolveAgentChatCustomizePanelState(
  input: AgentChatCustomizePanelInput,
): AgentChatCustomizePanelState {
  const isReadOnly = input.selectedMenu === 'agent-chat' && input.isAgentSelected;
  const canOpen =
    !input.isRestricted &&
    !input.isGeneratingResponse &&
    !input.isImageGenerationBlockingCustomize;

  return { canOpen, isReadOnly };
}
