export type AzureResponsesApiMessage = {
  type?: string;
  role: string;
  content: Array<{ type: string; text?: string; image_url?: string }>;
};

export type AzureResponsesApiChatMessage = {
  role: string;
  content: string | unknown[];
};

export function buildAzureResponsesApiInput(options: {
  messages: AzureResponsesApiChatMessage[];
  previousResponseId?: string;
  isRegenerate: boolean;
  convertMessage: (msg: AzureResponsesApiChatMessage) => AzureResponsesApiMessage | null;
}): { previousResponseId?: string; input: AzureResponsesApiMessage[] } {
  const { messages, previousResponseId, isRegenerate, convertMessage } = options;
  const usePreviousResponseId = Boolean(previousResponseId) && !isRegenerate;

  if (usePreviousResponseId) {
    const lastUserMessage = messages
      .filter((msg) => msg.role === 'user')
      .slice(-1)[0];
    const converted = lastUserMessage ? convertMessage(lastUserMessage) : null;
    return {
      previousResponseId,
      input: converted ? [converted] : [],
    };
  }

  const nonSystemMessages = messages.filter((msg) => msg.role !== 'system');
  let input = nonSystemMessages
    .map(convertMessage)
    .filter((msg): msg is AzureResponsesApiMessage => {
      if (msg === null) return false;
      return msg.content.length > 0;
    });

  while (input.length > 0) {
    const lastMsg = input[input.length - 1];
    if (lastMsg?.role === 'assistant') {
      input.pop();
    } else if (lastMsg?.content.length === 0) {
      input.pop();
    } else {
      break;
    }
  }

  return { input };
}
