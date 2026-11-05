// Global IME (Input Method Editor) handling for all inputs and textareas
// Prevents Enter key from triggering during IME composition (e.g., Japanese input)

// WeakMap to track IME composition state per element
const composingElements = new WeakMap<HTMLElement, boolean>();

/**
 * Initialize global IME handling for all inputs and textareas
 * This prevents Enter key from triggering submit/actions during IME composition
 */
export function initializeIMEHandling(): void {
  // Track when IME composition starts
  document.addEventListener('compositionstart', (e: CompositionEvent) => {
    const target = e.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      composingElements.set(target, true);
    }
  }, true); // Use capture phase to catch early

  // Track when IME composition ends
  document.addEventListener('compositionend', (e: CompositionEvent) => {
    const target = e.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      // Small delay to ensure composition fully ends before clearing flag
      setTimeout(() => {
        composingElements.delete(target);
      }, 0);
    }
  }, true); // Use capture phase to catch early

  // Intercept Enter key during IME composition
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    // Early return if not Enter key
    if (e.key !== 'Enter') {
      return;
    }

    const target = e.target as HTMLElement;
    
    // Only handle inputs and textareas
    if (!target || (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA')) {
      return;
    }

    // Check if this element is currently composing
    if (composingElements.has(target)) {
      // Prevent Enter from triggering during IME composition
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, true); // Use capture phase to intercept before React handlers
}

