/** Exploration state mirrored in the page URL for reload / share. */

export type ExploreUrlState = {
  focusIds: string[];
  selectedId: string | null;
  askIds: string[];
  browseFileId: string | null;
  browseTheme: string | null;
  hop: 1 | 2;
  rail: 'node' | 'answer';
};

const EMPTY: ExploreUrlState = {
  focusIds: [],
  selectedId: null,
  askIds: [],
  browseFileId: null,
  browseTheme: null,
  hop: 1,
  rail: 'node',
};

function splitIds(raw: string | null): string[] {
  if (!raw?.trim()) return [];
  return [
    ...new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

function joinIds(ids: readonly string[]): string {
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))].join(',');
}

export function readExploreUrl(
  params: URLSearchParams = new URLSearchParams(window.location.search),
): ExploreUrlState {
  const hopRaw = params.get('hop');
  const railRaw = params.get('rail');
  return {
    focusIds: splitIds(params.get('focus')),
    selectedId: params.get('sel')?.trim() || null,
    askIds: splitIds(params.get('ask')),
    browseFileId: params.get('file')?.trim() || null,
    browseTheme: params.get('theme')?.trim() || null,
    hop: hopRaw === '2' ? 2 : 1,
    rail: railRaw === 'answer' ? 'answer' : 'node',
  };
}

/** Merge explore fields into params (mutates). Omits defaults. */
export function applyExploreUrlParams(
  params: URLSearchParams,
  state: ExploreUrlState,
): void {
  const keys = ['focus', 'sel', 'ask', 'file', 'theme', 'hop', 'rail'] as const;
  for (const key of keys) params.delete(key);

  const focus = joinIds(state.focusIds);
  if (focus) params.set('focus', focus);

  if (state.selectedId?.trim()) params.set('sel', state.selectedId.trim());

  const ask = joinIds(state.askIds);
  if (ask) params.set('ask', ask);

  if (state.browseFileId?.trim()) {
    params.set('file', state.browseFileId.trim());
  }
  if (state.browseTheme?.trim()) {
    params.set('theme', state.browseTheme.trim());
  }
  if (state.hop === 2) params.set('hop', '2');
  if (state.rail === 'answer') params.set('rail', 'answer');
}

export function writeExploreUrl(state: ExploreUrlState): void {
  const params = new URLSearchParams(window.location.search);
  applyExploreUrlParams(params, state);
  const qs = params.toString();
  const next = qs
    ? `${window.location.pathname}?${qs}`
    : window.location.pathname;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === next) return;
  window.history.replaceState(null, '', next);
}

export function emptyExploreUrlState(): ExploreUrlState {
  return { ...EMPTY, focusIds: [], askIds: [] };
}

/** Page URL for one vector store. Null unless workspace and group are both known. */
export function vectorStorePageUrl(args: {
  vectorStoreId: string;
  workspaceId?: string;
  groupId?: string;
}): string | null {
  const vectorStoreId = args.vectorStoreId.trim();
  const workspaceId = args.workspaceId?.trim() ?? '';
  const groupId = args.groupId?.trim() ?? '';
  if (!vectorStoreId || !workspaceId || !groupId) return null;
  const params = new URLSearchParams({
    vectorStoreId,
    workspaceId,
    groupId,
  });
  return `/?${params.toString()}`;
}
