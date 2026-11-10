type Prompt = { type: 'prompt'; messages: { role: string; content: { type: string; text?: string | null; input?: unknown; content?: unknown }[] }[] };

export function decideGrokPrompt(frame: Prompt, marker: string, maxChars: number) {
  if (frame.type !== 'prompt' || !Array.isArray(frame.messages) || !marker ||
      !Number.isSafeInteger(maxChars) || maxChars < 1) throw new TypeError('Invalid prompt policy');
  let remaining = maxChars;
  for (const message of frame.messages) {
    if (!Array.isArray(message.content)) throw new TypeError('Invalid prompt blocks');
    for (const block of message.content) {
      if (!['text', 'attachment', 'tool_use', 'tool_result'].includes(block.type)) {
        return { action: 'deny', deny_reason: 'サポート対象外の入力形式です。', reference_id: 'prompt-block-type' };
      }
      const candidate = block.type === 'tool_use' ? block.input : block.type === 'tool_result' ? block.content : block.text;
      const serialized = typeof candidate === 'string' ? candidate : JSON.stringify(candidate) ?? '';
      remaining -= serialized.length;
      if (remaining < 0) return { action: 'deny', deny_reason: '検査可能なサイズを超えています。', reference_id: 'prompt-size' };
      if (serialized.includes(marker)) return { action: 'deny', deny_reason: '機密情報の可能性がある入力を除いてください。', reference_id: 'prompt-marker' };
    }
  }
  return { action: 'allow' };
}
