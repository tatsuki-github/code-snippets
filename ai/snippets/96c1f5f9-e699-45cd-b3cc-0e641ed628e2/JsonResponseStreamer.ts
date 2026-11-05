/**
 * JsonResponseStreamer - Streams the "response" field from JSON as tokens arrive
 * 
 * Handles the pattern: {"response": "...text...", ...}
 * Streams the text inside "response" field token by token.
 */

export type StreamState = 
  | 'waiting_for_pattern'        // Haven't seen {"response": " yet
  | 'streaming_response_value'   // Currently inside the response string
  | 'response_not_first'         // Another field came first (e.g., {"tools":)
  | 'done';                      // Response field complete

export class JsonResponseStreamer {
  private buffer: string = '';
  private state: StreamState = 'waiting_for_pattern';
  private streamedLength: number = 0;  // How much of the response string we've streamed
  private responseValueStart: number = -1;  // Index where response string value starts
  private escapeNext: boolean = false;
  private onChunk: ((chunk: string) => void) | null = null;

  constructor(onChunk?: (chunk: string) => void) {
    this.onChunk = onChunk || null;
  }

  /**
   * Process incoming token(s)
   */
  processToken(token: string): { shouldStream: boolean; chunk?: string } {
    this.buffer += token;

    // If we already determined response isn't first or we're done, just accumulate
    if (this.state === 'response_not_first' || this.state === 'done') {
      return { shouldStream: false };
    }

    // Waiting for the pattern {"response": "
    if (this.state === 'waiting_for_pattern') {
      const trimmed = this.buffer.trimStart();
      
      // Need enough chars to determine
      if (trimmed.length < 2) {
        return { shouldStream: false };
      }

      // Must start with {
      if (!trimmed.startsWith('{')) {
        this.state = 'response_not_first';
        return { shouldStream: false };
      }

      // Check for first key pattern
      const firstKeyMatch = trimmed.match(/^\{\s*"([^"]+)"\s*:/);
      if (firstKeyMatch) {
        const firstKey = firstKeyMatch[1];
        
        if (firstKey !== 'response') {
          // Another field is first (e.g., "tools")
          this.state = 'response_not_first';
          return { shouldStream: false };
        }

        // Response is first! Now look for the opening quote of the value
        const fullPatternMatch = this.buffer.match(/\{\s*"response"\s*:\s*"/);
        if (fullPatternMatch) {
          this.responseValueStart = this.buffer.indexOf(fullPatternMatch[0]) + fullPatternMatch[0].length;
          this.state = 'streaming_response_value';
          this.streamedLength = 0;
          this.escapeNext = false;
          
          // Try to extract any content already available
          return this.extractAndStream();
        }
      }
      
      return { shouldStream: false };
    }

    // Streaming the response value
    if (this.state === 'streaming_response_value') {
      return this.extractAndStream();
    }

    return { shouldStream: false };
  }

  /**
   * Extract new content from the response string and stream it
   */
  private extractAndStream(): { shouldStream: boolean; chunk?: string } {
    const startPos = this.responseValueStart + this.streamedLength;
    const available = this.buffer.substring(startPos);
    
    // Debug: log every 100th call or when available has content
    if (available.length > 0 && this.streamedLength % 500 === 0) {
      console.log(`[JsonResponseStreamer] extractAndStream: startPos=${startPos}, availableLen=${available.length}, streamedLength=${this.streamedLength}`);
    }
    
    let chunk = '';
    let i = 0;
    
    while (i < available.length) {
      const char = available[i];
      
      if (this.escapeNext) {
        // Handle escape sequences
        switch (char) {
          case 'n': chunk += '\n'; break;
          case 'r': chunk += '\r'; break;
          case 't': chunk += '\t'; break;
          case '"': chunk += '"'; break;
          case '\\': chunk += '\\'; break;
          case '/': chunk += '/'; break;
          default: chunk += char;
        }
        this.escapeNext = false;
        i++;
      } else if (char === '\\') {
        this.escapeNext = true;
        i++;
      } else if (char === '"') {
        // End of response string - we're done
        console.log(`[JsonResponseStreamer] Found closing quote at position ${i}, streamedLength=${this.streamedLength}, totalBuffer=${this.buffer.length}`);
        this.state = 'done';
        this.streamedLength += i + 1;  // +1 for the closing quote
        
        if (chunk && this.onChunk) {
          this.onChunk(chunk);
        }
        return { shouldStream: chunk.length > 0, chunk: chunk || undefined };
      } else {
        chunk += char;
        i++;
      }
    }
    
    // Update how much we've processed (excluding any pending escape)
    // We only count fully processed characters
    const processedCount = this.escapeNext ? i - 1 : i;
    this.streamedLength += processedCount;
    
    if (chunk && this.onChunk) {
      console.log(`[JsonResponseStreamer] Emitting chunk (len=${chunk.length}): "${chunk.substring(0, 30).replace(/\n/g, '\\n')}..."`);
      this.onChunk(chunk);
    } else if (chunk) {
      console.log(`[JsonResponseStreamer] WARNING: chunk="${chunk.substring(0, 50)}..." but onChunk is null!`);
    } else {
      console.log(`[JsonResponseStreamer] No chunk to emit, processed=${processedCount}, availableLen was=${available.length}`);
    }
    
    return { shouldStream: chunk.length > 0, chunk: chunk || undefined };
  }

  /**
   * Get the full accumulated buffer
   */
  getBuffer(): string {
    return this.buffer;
  }

  /**
   * Check if response field was detected as first
   */
  isResponseFirst(): boolean {
    return this.state === 'streaming_response_value' || this.state === 'done';
  }

  /**
   * Check if streaming is complete
   */
  isDone(): boolean {
    return this.state === 'done' || this.state === 'response_not_first';
  }

  /**
   * Get current state (for debugging/fallback logic)
   */
  getState(): StreamState {
    return this.state;
  }
}
