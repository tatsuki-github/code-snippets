/**
 * JsonActionsStreamer - Streams individual action objects from JSON as tokens arrive
 * 
 * Handles the pattern: {"actions": [{...}, {...}], ...}
 * Emits each complete action object as it's parsed.
 */

export type ActionsStreamState = 
  | 'waiting_for_pattern'        // Haven't seen "actions": [ yet
  | 'inside_actions_array'       // Inside the actions array, looking for objects
  | 'inside_action_object'       // Currently inside an action object
  | 'actions_complete'           // Actions array closed
  | 'no_actions';                // Response doesn't have actions first or no actions field

export class JsonActionsStreamer {
  private buffer: string = '';
  private state: ActionsStreamState = 'waiting_for_pattern';
  private actionsArrayStart: number = -1;
  private currentActionStart: number = -1;
  private braceDepth: number = 0;
  private inString: boolean = false;
  private escapeNext: boolean = false;
  private processedUpTo: number = 0;
  private onAction: ((actionJson: string) => void) | null = null;

  constructor(onAction?: (actionJson: string) => void) {
    this.onAction = onAction || null;
  }

  /**
   * Process incoming token(s)
   */
  processToken(token: string): { hasAction: boolean; actionJson?: string } {
    this.buffer += token;

    if (this.state === 'no_actions' || this.state === 'actions_complete') {
      return { hasAction: false };
    }

    // Waiting for "actions": [ pattern
    if (this.state === 'waiting_for_pattern') {
      // Look for "actions": [ pattern
      const actionsMatch = this.buffer.match(/"actions"\s*:\s*\[/);
      if (actionsMatch) {
        this.actionsArrayStart = this.buffer.indexOf(actionsMatch[0]) + actionsMatch[0].length;
        this.state = 'inside_actions_array';
        this.processedUpTo = this.actionsArrayStart;
        // Continue to parse what we have
      } else {
        // Check if we can determine there won't be actions (e.g., response field first and no actions)
        // For now, keep waiting
        return { hasAction: false };
      }
    }

    // Parse character by character from where we left off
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
        } else if (char === ']') {
          // End of actions array
          this.state = 'actions_complete';
          this.processedUpTo = i + 1;
          return { hasAction, actionJson: lastEmittedAction };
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
            
            if (this.onAction) {
              this.onAction(actionJson);
            }
            
            lastEmittedAction = actionJson;
            hasAction = true;
            
            // Go back to looking for next action
            this.state = 'inside_actions_array';
            this.currentActionStart = -1;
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
   * Mark as no actions (called when we know response doesn't have actions)
   */
  markNoActions(): void {
    this.state = 'no_actions';
  }
}
