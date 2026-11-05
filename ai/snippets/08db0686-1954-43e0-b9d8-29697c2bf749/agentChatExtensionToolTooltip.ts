export const VECTOR_TOOL_EXCLUSIVITY_TOOLTIP =
  'Bedrock では画像生成とベクトルストアは同時に使えません。Web検索・Code Interpreter・Artifacts・Deep Research・MCP、および Azure の画像生成は併用できます。';

export const BEDROCK_IMAGE_VECTOR_EXCLUSIVITY_TOOLTIP =
  'Bedrock では画像生成とベクトルストアは同時に使えません。';

/** 簡易AIエージェント選択中、エージェント設定で利用できない拡張ツール */
export const SIMPLE_AI_AGENT_SELECTION_BLOCKS_TOOL_CHANGE_TOOLTIP =
  '簡易AIエージェント選択中は変更できません';

/** 簡易AIエージェント選択中、エージェントが有効化している拡張ツールのトグル */
export const SIMPLE_AI_AGENT_ACTIVE_TOOL_LOCKED_TOOLTIP =
  'エージェントを解除すると変更できます';

export type AgentChatExtensionToolDisableTitleInput = {
  vectorBlocked: boolean;
  profileUnavailable: boolean;
  agentUsesToolClickLocked: boolean;
};

export function resolveAgentChatExtensionToolDisableTitle(
  input: AgentChatExtensionToolDisableTitleInput,
): string | undefined {
  if (input.vectorBlocked) {
    return VECTOR_TOOL_EXCLUSIVITY_TOOLTIP;
  }
  if (input.profileUnavailable) {
    return SIMPLE_AI_AGENT_SELECTION_BLOCKS_TOOL_CHANGE_TOOLTIP;
  }
  if (input.agentUsesToolClickLocked) {
    return SIMPLE_AI_AGENT_ACTIVE_TOOL_LOCKED_TOOLTIP;
  }
  return undefined;
}
