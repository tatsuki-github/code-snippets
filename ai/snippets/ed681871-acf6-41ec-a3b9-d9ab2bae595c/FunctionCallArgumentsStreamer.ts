/**
 * FunctionCallArgumentsStreamer - Streams actions from function call arguments JSON as tokens arrive
 * 
 * Handles the pattern: {"actions": [{...}, {...}], ...}
 * Parses function call arguments JSON and extracts complete action objects as they stream.
 * Specifically designed for mutate_workflow tool arguments.
 */

export type ArgumentsStreamState = 
  | 'waiting_for_actions'        // Haven't seen "actions": [ yet
  | 'inside_actions_array'       // Inside the actions array, looking for objects
  | 'inside_action_object'       // Currently inside an action object
  | 'actions_complete'           // Actions array closed
  | 'no_actions';                // No actions field found

export class FunctionCallArgumentsStreamer {
  private buffer: string = '';
  private state: ArgumentsStreamState = 'waiting_for_actions';
  private actionsArrayStart: number = -1;
  private currentActionStart: number = -1;
  private braceDepth: number = 0;
  private bracketDepth: number = 0;
  private inString: boolean = false;
  private escapeNext: boolean = false;
  private processedUpTo: number = 0;
  private onAction: ((actionJson: string) => void) | null = null;
  private toolName: string = '';

  constructor(onAction?: (actionJson: string) => void, toolName: string = '') {
    this.onAction = onAction || null;
    this.toolName = toolName;
  }

  /**
   * Process incoming token(s) from function call arguments
   */
  processToken(token: string): { hasAction: boolean; actionJson?: string } {
    this.buffer += token;

    if (this.state === 'no_actions' || this.state === 'actions_complete') {
      return { hasAction: false };
    }

    // Waiting for "actions": [ pattern
    if (this.state === 'waiting_for_actions') {
      // Look for "actions": [ pattern
      const actionsMatch = this.buffer.match(/"actions"\s*:\s*\[/);
      if (actionsMatch) {
        this.actionsArrayStart = this.buffer.indexOf(actionsMatch[0]) + actionsMatch[0].length;
        this.state = 'inside_actions_array';
        this.processedUpTo = this.actionsArrayStart;
        this.bracketDepth = 1; // We're inside the opening bracket
        // Continue to parse what we have
      } else {
        // Check if we can determine there won't be actions
        // If we've seen enough content and no "actions" field, mark as no_actions
        if (this.buffer.length > 100 && !this.buffer.includes('"actions"')) {
          this.state = 'no_actions';
          return { hasAction: false };
        }
        return { hasAction: false };
      }
    }

    // Parse buffer character by character to find complete action objects
    return this.parseBuffer();
  }

  /**
   * Parse buffer character by character to find complete action objects
   */
  private parseBuffer(): { hasAction: boolean; actionJson?: string } {
    let lastEmittedAction: string | undefined;
    let hasAction = false;

    for (let i = this.processedUpTo; i < this.buffer.length; i++) {
      const char = this.buffer[i];

      // Handle escape sequences in strings
      if (this.escapeNext) {
        this.escapeNext = false;
        continue;
      }

      if (char === '\\' && this.inString) {
        this.escapeNext = true;
        continue;
      }

      // Handle string boundaries
      if (char === '"' && !this.escapeNext) {
        this.inString = !this.inString;
        continue;
      }

      // Skip everything inside strings
      if (this.inString) {
        continue;
      }

      // Handle structural characters
      if (this.state === 'inside_actions_array') {
        if (char === '{') {
          // Start of an action object
          this.state = 'inside_action_object';
          this.currentActionStart = i;
          this.braceDepth = 1;
        } else if (char === '[') {
          this.bracketDepth++;
        } else if (char === ']') {
          this.bracketDepth--;
          if (this.bracketDepth === 0) {
            // End of actions array
            this.state = 'actions_complete';
            this.processedUpTo = i + 1;
            return { hasAction, actionJson: lastEmittedAction };
          }
        }
        // Skip whitespace and commas
      } else if (this.state === 'inside_action_object') {
        if (char === '{') {
          this.braceDepth++;
        } else if (char === '}') {
          this.braceDepth--;
          
          if (this.braceDepth === 0) {
            // Complete action object found!
            const actionJson = this.buffer.substring(this.currentActionStart, i + 1);
            
            try {
              // Validate it's valid JSON before emitting
              const parsed = JSON.parse(actionJson);
              
              if (this.onAction) {
                this.onAction(actionJson);
              }
              
              lastEmittedAction = actionJson;
              hasAction = true;
              
              // Go back to looking for next action
              this.state = 'inside_actions_array';
              this.currentActionStart = -1;
            } catch (e) {
              // Invalid JSON - might be incomplete, continue parsing
              console.warn(`[FunctionCallArgumentsStreamer] Invalid action JSON: ${actionJson.substring(0, 50)}...`);
            }
          }
        }
      }
    }

    this.processedUpTo = this.buffer.length;
    return { hasAction, actionJson: lastEmittedAction };
  }

  /**
   * Get the full accumulated buffer
   */
  getBuffer(): string {
    return this.buffer;
  }

  /**
   * Check if actions were found
   */
  hasActions(): boolean {
    return this.state === 'inside_actions_array' || 
           this.state === 'inside_action_object' || 
           this.state === 'actions_complete';
  }

  /**
   * Check if actions streaming is complete
   */
  isComplete(): boolean {
    return this.state === 'actions_complete' || this.state === 'no_actions';
  }

  /**
   * Get current state
   */
  getState(): ArgumentsStreamState {
    return this.state;
  }

  /**
   * Reset streamer for new function call
   */
  reset(): void {
    this.buffer = '';
    this.state = 'waiting_for_actions';
    this.actionsArrayStart = -1;
    this.currentActionStart = -1;
    this.braceDepth = 0;
    this.bracketDepth = 0;
    this.inString = false;
    this.escapeNext = false;
    this.processedUpTo = 0;
  }
}
