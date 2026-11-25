/**
 * List — アイコン・アバター・2 行目の説明・右端の操作を持つ汎用リスト（設定画面・メンバー一覧・ファイル一覧）
 *
 * 設計参考: Material UI List / ListItem, Vuetify v-list, Ant Design List
 * - 行は 3 種: 表示だけ / href のリンク / onClick のボタン（行全体が押せる）
 * - 行全体が押せる行でも、右端の action（メニュー・スイッチ）は別のボタンとして押せる（入れ子にしない）
 * - selected で選択中の見た目と aria-current、disabled で無効、subheader で見出しごとに区切る
 * - dense で行の高さを詰める。divided で区切り線
 * - loading で行の形のスケルトン、空なら empty を表示
 */

import { ReactNode } from "react";

export interface ListItemData {
  id: string;
  primary: ReactNode;
  secondary?: ReactNode;
  /** 左のアイコン・アバター */
  leading?: ReactNode;
  /** 右端の操作（ボタン・スイッチなど） */
  action?: ReactNode;
  /** 右端の補足（日時・件数など） */
  meta?: ReactNode;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
}

export interface ListSection {
  subheader?: ReactNode;
  items: ListItemData[];
}

interface ListProps {
  sections: ListSection[];
  "aria-label"?: string;
  dense?: boolean;
  divided?: boolean;
  loading?: boolean;
  loadingRows?: number;
  empty?: ReactNode;
  className?: string;
}

function Row({ item, dense }: { item: ListItemData; dense: boolean }) {
  const body = (
    <>
      {item.leading && <span className="flex shrink-0 items-center text-slate-500">{item.leading}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-900">{item.primary}</span>
        {item.secondary && <span className="mt-0.5 block truncate text-xs text-slate-500">{item.secondary}</span>}
      </span>
      {item.meta && <span className="shrink-0 text-xs text-slate-400">{item.meta}</span>}
    </>
  );
  const pad = dense ? "py-1.5" : "py-3";
  const interactive = !item.disabled && (item.href || item.onClick);
  const cls = [
    "flex min-w-0 flex-1 items-center gap-3 px-4 text-left outline-none",
    pad,
    interactive ? "hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500" : "",
    item.selected ? "bg-blue-50 hover:bg-blue-50" : "",
    item.disabled ? "cursor-not-allowed opacity-50" : "",
  ].join(" ");
  return (
    <li className="flex items-center">
      {item.href && !item.disabled ? (
        <a href={item.href} aria-current={item.selected ? "page" : undefined} className={cls}>
          {body}
        </a>
      ) : item.onClick ? (
        <button type="button" disabled={item.disabled} aria-pressed={item.selected} onClick={item.onClick} className={cls}>
          {body}
        </button>
      ) : (
        <div aria-disabled={item.disabled || undefined} className={cls}>
          {body}
        </div>
      )}
      {item.action && <span className="shrink-0 pr-3">{item.action}</span>}
    </li>
  );
}

export function List({ sections, "aria-label": ariaLabel, dense = false, divided = true, loading = false, loadingRows = 3, empty = "項目がありません", className = "" }: ListProps) {
  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const ul = ["bg-white", divided ? "divide-y divide-slate-100" : ""].join(" ");
  if (loading) {
    return (
      <ul aria-label={ariaLabel} aria-busy="true" className={[ul, className].join(" ")}>
        {Array.from({ length: loadingRows }, (_, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3">
            <span className="h-8 w-8 animate-pulse rounded-full bg-slate-200" />
            <span className="flex-1 space-y-1.5">
              <span className="block h-3 w-1/3 animate-pulse rounded bg-slate-200" />
              <span className="block h-2.5 w-1/2 animate-pulse rounded bg-slate-100" />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (total === 0) return <p className={["px-4 py-8 text-center text-sm text-slate-500", className].join(" ")}>{empty}</p>;
  return (
    <div aria-label={ariaLabel} role={ariaLabel ? "region" : undefined} className={className}>
      {sections.map((s, i) => (
        <div key={i}>
          {s.subheader && <div className="bg-slate-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{s.subheader}</div>}
          <ul className={ul}>
            {s.items.map((item) => (
              <Row key={item.id} item={item} dense={dense} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
