/** データベース画面の「閲覧モード」クエリ（管理者が編集 UI を隠すとき） */
export const DATABASE_VIEW_MODE_PARAM = "mode";
export const DATABASE_VIEW_MODE_VALUE = "view";

export function lastSearchParam(
  sp: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const v = sp[key];
  if (Array.isArray(v)) return v[v.length - 1];
  return v;
}

/** `/d/[databaseId]` 一覧で編集 UI を出さない（未ログイン or 管理者の閲覧モード） */
export function isDatabaseListViewPresentation(
  canEdit: boolean,
  sp: Record<string, string | string[] | undefined>,
): boolean {
  if (!canEdit) return true;
  return lastSearchParam(sp, DATABASE_VIEW_MODE_PARAM) === DATABASE_VIEW_MODE_VALUE;
}

/** `/d/.../p/...` で未ログイン閲覧と同じブロック表示にする */
export function isPageDetailViewPresentation(
  canEdit: boolean,
  sp: Record<string, string | string[] | undefined>,
): boolean {
  if (!canEdit) return true;
  const mode = lastSearchParam(sp, DATABASE_VIEW_MODE_PARAM);
  const view = lastSearchParam(sp, "view");
  return mode === DATABASE_VIEW_MODE_VALUE || view === "preview";
}

export function withModeViewQuery(basePath: string, extra?: URLSearchParams): string {
  const u = extra ? new URLSearchParams(extra) : new URLSearchParams();
  u.set(DATABASE_VIEW_MODE_PARAM, DATABASE_VIEW_MODE_VALUE);
  const q = u.toString();
  return q ? `${basePath}?${q}` : basePath;
}

/** 一覧のプレビュー表・リストからページ詳細へ（未ログインは view のみ） */
export function buildPageDetailBrowseQuery(opts: {
  returnTo?: string;
  /** 管理者が閲覧モードのとき URL に mode=view を付与（一覧へ戻るときの状態と揃える） */
  adminBrowseMode?: boolean;
}): string {
  const q = new URLSearchParams();
  if (opts.adminBrowseMode) {
    q.set(DATABASE_VIEW_MODE_PARAM, DATABASE_VIEW_MODE_VALUE);
  }
  q.set("view", "preview");
  if (opts.returnTo?.startsWith("/")) q.set("returnTo", opts.returnTo);
  return q.toString();
}
