/**
 * DescriptionList — 「項目名: 値」を並べる詳細表示（顧客詳細・注文内容・契約情報）
 *
 * 設計参考: Ant Design Descriptions, Chakra UI DataList, Tailwind UI Description lists
 * - dl / dt / dd で組む（表ではなく「名前と値の組」なので読み上げも自然）
 * - columns で 1〜3 列。span で 1 項目を複数列ぶち抜きにできる（住所・備考など長い値）
 * - layout="horizontal" は項目名を左・値を右、"vertical" は項目名の下に値
 * - 値が空（null / undefined / ""）なら empty（既定「—」）を出す。copyable で値のコピーボタン
 * - 狭い画面では自動で 1 列になる
 */

import { ReactNode, useState } from "react";

export interface DescriptionItem {
  label: ReactNode;
  value: ReactNode;
  span?: 1 | 2 | 3;
  /** コピー用の文字列（指定すると値の横にコピーボタン） */
  copyText?: string;
}

interface DescriptionListProps {
  items: DescriptionItem[];
  title?: ReactNode;
  extra?: ReactNode;
  columns?: 1 | 2 | 3;
  layout?: "horizontal" | "vertical";
  bordered?: boolean;
  empty?: ReactNode;
  className?: string;
}

const COLS = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3" } as const;
const SPAN = { 1: "", 2: "sm:col-span-2", 3: "sm:col-span-2 lg:col-span-3" } as const;

export const isEmptyValue = (v: ReactNode) => v === null || v === undefined || v === "" || v === false;

function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={done ? "コピーしました" : "値をコピー"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* 権限がない環境では何もしない */
        }
      }}
      className="ml-2 rounded px-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
    >
      {done ? "✓" : "⧉"}
    </button>
  );
}

export function DescriptionList({ items, title, extra, columns = 2, layout = "horizontal", bordered = false, empty = "—", className = "" }: DescriptionListProps) {
  const horizontal = layout === "horizontal";
  return (
    <section className={className}>
      {(title || extra) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h3 className="text-base font-semibold text-slate-900">{title}</h3>}
          {extra}
        </div>
      )}
      <dl className={["grid grid-cols-1", COLS[columns], bordered ? "overflow-hidden rounded-lg border border-slate-200 [&>div]:border-b [&>div]:border-slate-200" : "gap-x-6 gap-y-4"].join(" ")}>
        {items.map((item, i) => (
          <div key={i} className={[SPAN[Math.min(item.span ?? 1, columns) as 1 | 2 | 3], horizontal ? "flex gap-3" : "", bordered ? "px-4 py-3" : ""].join(" ")}>
            <dt className={["text-sm text-slate-500", horizontal ? "w-28 shrink-0" : "mb-1"].join(" ")}>{item.label}</dt>
            <dd className="min-w-0 break-words text-sm text-slate-900">
              {isEmptyValue(item.value) ? <span className="text-slate-400">{empty}</span> : item.value}
              {item.copyText && <CopyText text={item.copyText} />}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
