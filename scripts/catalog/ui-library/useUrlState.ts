/**
 * useUrlState — 一覧の絞り込み・並び順・ページ番号を URL のクエリと同期する
 *
 * 設計参考: nuqs, TanStack Router の search params, Next.js の useSearchParams
 * - 状態を URL に置くので、リロード・共有リンク・戻る/進むで同じ画面に戻れる
 * - 既定値と同じ値はクエリから消す（URL を短く保つ）。配列は同じキーを繰り返す（?tag=a&tag=b）
 * - 既定は history.replaceState（入力のたびに履歴を増やさない）。push: true でページ送りなどを履歴に残す
 * - 戻る/進む（popstate）とほかの useUrlState の更新にも追従する。ルーターを使う場合は read / write を差し替える
 */

import { useCallback, useEffect, useRef, useState } from "react";

type Value = string | number | boolean | string[];
export type UrlSchema = Record<string, Value>;

/** クエリ文字列を、既定値の型に合わせて読む。読めない値は既定値 */
export function parseQuery<S extends UrlSchema>(search: string, defaults: S): S {
  const params = new URLSearchParams(search);
  const out = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof S & string)[]) {
    const d = defaults[key];
    if (Array.isArray(d)) {
      if (params.has(key)) out[key] = params.getAll(key).filter(Boolean) as S[typeof key];
      continue;
    }
    const raw = params.get(key);
    if (raw === null) continue;
    if (typeof d === "number") {
      const n = Number(raw);
      if (raw.trim() !== "" && Number.isFinite(n)) out[key] = n as S[typeof key];
    } else if (typeof d === "boolean") {
      if (raw === "1" || raw === "true") out[key] = true as S[typeof key];
      else if (raw === "0" || raw === "false") out[key] = false as S[typeof key];
    } else out[key] = raw as S[typeof key];
  }
  return out;
}

/** state をクエリへ書く。schema 外のキーはそのまま残し、既定値と同じものは消す */
export function writeQuery<S extends UrlSchema>(search: string, state: S, defaults: S): string {
  const params = new URLSearchParams(search);
  for (const key of Object.keys(defaults)) {
    params.delete(key);
    const v = state[key];
    const d = defaults[key];
    if (JSON.stringify(v) === JSON.stringify(d)) continue;
    if (Array.isArray(v)) v.forEach((x) => params.append(key, x));
    else if (typeof v === "boolean") params.set(key, v ? "1" : "0");
    else params.set(key, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

const EVENT = "url-state-change";

export function useUrlState<S extends UrlSchema>(defaults: S, { push = false }: { push?: boolean } = {}) {
  const defaultsRef = useRef(defaults);
  // SSR では既定値。マウント後に URL から読む
  const [state, setState] = useState<S>(defaults);

  useEffect(() => {
    const sync = () => setState(parseQuery(window.location.search, defaultsRef.current));
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener(EVENT, sync);
    };
  }, []);

  const update = useCallback(
    (patch: Partial<S> | ((prev: S) => Partial<S>)) => {
      const current = parseQuery(window.location.search, defaultsRef.current);
      const next = { ...current, ...(typeof patch === "function" ? patch(current) : patch) };
      const search = writeQuery(window.location.search, next, defaultsRef.current);
      const url = `${window.location.pathname}${search}${window.location.hash}`;
      if (push) window.history.pushState(window.history.state, "", url);
      else window.history.replaceState(window.history.state, "", url);
      window.dispatchEvent(new Event(EVENT));
    },
    [push],
  );

  const reset = useCallback(() => update(defaultsRef.current), [update]);
  return [state, update, reset] as const;
}
