type EscapeLayer = { run: () => void; ignoreFormFieldTarget: boolean };
const stack: EscapeLayer[] = [];
let attached = false;

function isFormControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (target.closest('[contenteditable="true"]')) return true;
  return false;
}

function onDocumentKeyDownCapture(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || stack.length === 0) return;
  const top = stack[stack.length - 1];
  if (!top.ignoreFormFieldTarget && isFormControlTarget(event.target)) return;
  top.run();
}

function ensureAttached(): void {
  if (attached) return;
  document.addEventListener('keydown', onDocumentKeyDownCapture, true);
  attached = true;
}

function detachIfEmpty(): void {
  if (stack.length === 0 && attached) {
    document.removeEventListener('keydown', onDocumentKeyDownCapture, true);
    attached = false;
  }
}

export function pushDialogEscapeLayer(
  run: () => void,
  options?: { ignoreFormFieldTarget?: boolean },
): () => void {
  ensureAttached();
  const layer: EscapeLayer = {
    run,
    ignoreFormFieldTarget: Boolean(options?.ignoreFormFieldTarget),
  };
  stack.push(layer);
  return () => {
    const idx = stack.lastIndexOf(layer);
    if (idx !== -1) stack.splice(idx, 1);
    detachIfEmpty();
  };
}

export function __resetDialogEscapeStackForTests(): void {
  stack.length = 0;
  if (attached) {
    document.removeEventListener('keydown', onDocumentKeyDownCapture, true);
    attached = false;
  }
}
