export type FocusSnapshot = {
  selectedId: string | null;
  focusConceptIds: string[];
  ragBrowseFileId: string | null;
  ragBrowseTheme: string | null;
};

export type FocusHistoryState = {
  stack: FocusSnapshot[];
  index: number;
};

export const EMPTY_FOCUS_HISTORY: FocusHistoryState = {
  stack: [],
  index: -1,
};

export function sameFocusSnapshot(
  a: FocusSnapshot,
  b: FocusSnapshot,
): boolean {
  return (
    a.selectedId === b.selectedId &&
    a.ragBrowseFileId === b.ragBrowseFileId &&
    a.ragBrowseTheme === b.ragBrowseTheme &&
    a.focusConceptIds.length === b.focusConceptIds.length &&
    a.focusConceptIds.every((id, i) => id === b.focusConceptIds[i])
  );
}

export function recordFocusSnapshot(
  prev: FocusHistoryState,
  snap: FocusSnapshot,
  max = 50,
): FocusHistoryState {
  const base = prev.index >= 0 ? prev.stack.slice(0, prev.index + 1) : [];
  const last = base[base.length - 1];
  if (last && sameFocusSnapshot(last, snap)) {
    return prev;
  }
  const stack = [...base, snap].slice(-max);
  return { stack, index: stack.length - 1 };
}

export function stepFocusHistory(
  prev: FocusHistoryState,
  delta: -1 | 1,
): { next: FocusHistoryState; snap: FocusSnapshot | null } {
  const index = prev.index + delta;
  if (index < 0 || index >= prev.stack.length) {
    return { next: prev, snap: null };
  }
  return {
    next: { stack: prev.stack, index },
    snap: prev.stack[index]!,
  };
}
