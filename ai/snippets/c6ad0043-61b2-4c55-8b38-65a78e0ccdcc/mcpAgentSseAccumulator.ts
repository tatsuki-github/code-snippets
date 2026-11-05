/**
 * Strands MCP /agentChat 上流が返す SSE を通過させつつ本文・usage を蓄積する。
 * フロントの parseMcpAgentStream と同一の event / data 解釈。
 */

export class McpAgentSseAccumulator {
  private lineBuffer = '';
  private currentEvent = '';
  private text = '';
  private thinking = '';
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
    if (this.lineBuffer.length > 0) {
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
    const dataStr = trimmed.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') {
      return;
    }
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(dataStr) as Record<string, unknown>;
    } catch {
      return;
    }

    if (this.currentEvent === 'usage_metadata') {
      this.inputTokens = Number(data.input_tokens ?? 0) || 0;
      this.outputTokens = Number(data.output_tokens ?? 0) || 0;
      this.currentEvent = '';
      return;
    }

    if (typeof data.text === 'string') {
      this.text += data.text;
    } else if (typeof data.content === 'string') {
      this.text += data.content;
    } else if (typeof data.thinkingContent === 'string') {
      this.thinking += data.thinkingContent;
    }
    this.currentEvent = '';
  }

  /** フロントの thinkingContent 表示と同じ結合ルール */
  getDisplayText(): string {
    const t = this.text.trim();
    const th = this.thinking.trim();
    if (th) {
      return t ? `${t}\n\n---\n\n${th}` : th;
    }
    return t;
  }

  getUsageForChatPersistence(): { prompt_tokens: number; completion_tokens: number } | undefined {
    if (this.inputTokens <= 0 && this.outputTokens <= 0) {
      return undefined;
    }
    return { prompt_tokens: this.inputTokens, completion_tokens: this.outputTokens };
  }
}
