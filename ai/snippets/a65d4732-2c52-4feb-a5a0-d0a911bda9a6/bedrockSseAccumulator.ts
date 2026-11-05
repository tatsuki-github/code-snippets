/**
 * awsBedrockChat がクライアントへ書き出す SSE チャンクから本文と usage を蓄積する。
 */

export class BedrockSseAccumulator {
  private lineBuffer = '';
  private currentEvent = '';
  contentText = '';
  private inputTokens = 0;
  private outputTokens = 0;

  feed(chunk: string): void {
    this.lineBuffer += chunk;
    const lines = this.lineBuffer.split('\n');
    this.lineBuffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      this.consumeLine(rawLine);
    }
  }

  flush(): void {
    if (this.lineBuffer.trim()) {
      this.consumeLine(this.lineBuffer);
      this.lineBuffer = '';
    }
  }

  private consumeLine(line: string): void {
    const trimmed = line.replace(/\r$/, '');
    if (trimmed.startsWith('event:')) {
      this.currentEvent = trimmed.slice(6).trim();
      return;
    }
    if (!trimmed.startsWith('data:')) {
      return;
    }
    const payload = trimmed.slice(5).trim();
    if (!payload) {
      return;
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(payload) as Record<string, unknown>;
    } catch {
      return;
    }

    if (this.currentEvent === 'usage_metadata' || parsed.usage_metadata) {
      const u = (this.currentEvent === 'usage_metadata' ? parsed : (parsed.usage_metadata ?? parsed)) as Record<string, unknown>;
      this.inputTokens = Number(u.input_tokens ?? u.inputTokens ?? 0) || 0;
      this.outputTokens = Number(u.output_tokens ?? u.outputTokens ?? 0) || 0;
      this.currentEvent = '';
      return;
    }

    if (typeof parsed.content === 'string' && parsed.content.length > 0) {
      this.contentText += parsed.content;
    }
    this.currentEvent = '';
  }

  getUsageForChatPersistence(): { prompt_tokens: number; completion_tokens: number } | undefined {
    if (this.inputTokens <= 0 && this.outputTokens <= 0) {
      return undefined;
    }
    return { prompt_tokens: this.inputTokens, completion_tokens: this.outputTokens };
  }
}
