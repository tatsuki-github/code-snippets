/**
 * CodeDiff — 2 つのコードの違いを、左右に並べる（split）か 1 列にまとめる（unified）かで見せる差分表示
 *
 * 設計参考: Mantine Diff, Magic UI Code Comparison, GitHub の差分表示
 * - 行の差分は最長共通部分列（LCS）で求める（diffLines は純粋関数で export）。前後の共通行を先に除いて計算を軽くする
 * - 追加は緑・削除は赤の背景に加え、行頭の「+」「−」と読み上げ用の「追加」「削除」で色に頼らず伝える。行番号付き
 * - 並列表示では削除と追加の塊を行ごとに向かい合わせる（splitRows）。表示の切り替えはボタン（aria-pressed）
 * - context を渡すと、変更から離れた変更なしの行をたたみ、「n 行を表示」で開ける（foldRanges）
 */

import { useState } from "react";

export interface DiffLine {
  type: "same" | "add" | "del";
  text: string;
  /** 変更前の行番号（追加行には無い） */
  oldNo?: number;
  /** 変更後の行番号（削除行には無い） */
  newNo?: number;
}

const splitText = (s: string) =>
  s === "" ? [] : s.replace(/\r\n?/g, "\n").split("\n");

/** 行単位の差分（LCS）。同じ位置では削除を先、追加を後に並べる */
export function diffLines(
  oldText: string,
  newText: string,
  options: { ignoreTrailingSpace?: boolean } = {},
): DiffLine[] {
  const a = splitText(oldText);
  const b = splitText(newText);
  const key = (s: string) =>
    options.ignoreTrailingSpace ? s.replace(/\s+$/, "") : s;
  let pre = 0;
  while (pre < a.length && pre < b.length && key(a[pre]) === key(b[pre])) pre++;
  let suf = 0;
  while (
    suf < a.length - pre &&
    suf < b.length - pre &&
    key(a[a.length - 1 - suf]) === key(b[b.length - 1 - suf])
  )
    suf++;
  const am = a.slice(pre, a.length - suf);
  const bm = b.slice(pre, b.length - suf);
  const out: DiffLine[] = [];
  for (let i = 0; i < pre; i++)
    out.push({ type: "same", text: b[i], oldNo: i + 1, newNo: i + 1 });
  const n = am.length;
  const m = bm.length;
  if (n * m > 4_000_000) {
    // 大きすぎる中間部分は、まとめて削除→追加として扱う
    am.forEach((t, i) =>
      out.push({ type: "del", text: t, oldNo: pre + i + 1 }),
    );
    bm.forEach((t, j) =>
      out.push({ type: "add", text: t, newNo: pre + j + 1 }),
    );
  } else {
    const dp = new Uint32Array((n + 1) * (m + 1));
    const at = (i: number, j: number) => i * (m + 1) + j;
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        dp[at(i, j)] =
          key(am[i]) === key(bm[j])
            ? dp[at(i + 1, j + 1)] + 1
            : Math.max(dp[at(i + 1, j)], dp[at(i, j + 1)]);
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && key(am[i]) === key(bm[j])) {
        out.push({
          type: "same",
          text: bm[j],
          oldNo: pre + i + 1,
          newNo: pre + j + 1,
        });
        i++;
        j++;
      } else if (j >= m || (i < n && dp[at(i + 1, j)] >= dp[at(i, j + 1)])) {
        out.push({ type: "del", text: am[i], oldNo: pre + i + 1 });
        i++;
      } else {
        out.push({ type: "add", text: bm[j], newNo: pre + j + 1 });
        j++;
      }
    }
  }
  for (let k = 0; k < suf; k++)
    out.push({
      type: "same",
      text: b[b.length - suf + k],
      oldNo: a.length - suf + k + 1,
      newNo: b.length - suf + k + 1,
    });
  return out;
}

/** 追加・削除の行数 */
export const diffStats = (lines: DiffLine[]) => ({
  added: lines.filter((l) => l.type === "add").length,
  removed: lines.filter((l) => l.type === "del").length,
});

export interface SplitRow {
  left: DiffLine | null;
  right: DiffLine | null;
}

/** 並列表示の行。連続する削除と、その直後の追加を 1 行ずつ向かい合わせる */
export function splitRows(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].type === "same") {
      rows.push({ left: lines[i], right: lines[i] });
      i++;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i].type === "del") dels.push(lines[i++]);
    while (i < lines.length && lines[i].type === "add") adds.push(lines[i++]);
    for (let k = 0; k < Math.max(dels.length, adds.length); k++)
      rows.push({ left: dels[k] ?? null, right: adds[k] ?? null });
  }
  return rows;
}

/** 変更から context 行より離れた変更なしの範囲 [from, to)。短すぎる範囲（2 行未満）はたたまない */
export function foldRanges(
  changed: boolean[],
  context: number,
): [number, number][] {
  const near = changed.map(() => false);
  changed.forEach((c, i) => {
    if (!c) return;
    for (
      let k = Math.max(0, i - context);
      k <= Math.min(changed.length - 1, i + context);
      k++
    )
      near[k] = true;
  });
  const out: [number, number][] = [];
  let start = -1;
  near.forEach((v, i) => {
    if (!v && start < 0) start = i;
    if ((v || i === near.length - 1) && start >= 0) {
      const end = v ? i : i + 1;
      if (end - start >= 2) out.push([start, end]);
      start = -1;
    }
  });
  return out;
}

export type DiffView = "split" | "unified";

export interface CodeDiffProps {
  oldCode: string;
  newCode: string;
  oldTitle?: string;
  newTitle?: string;
  /** 表示方法（制御）。省略で defaultView から内部で持つ */
  view?: DiffView;
  defaultView?: DiffView;
  onViewChange?: (view: DiffView) => void;
  /** 変更の前後に残す変更なしの行数（省略で全部出す） */
  context?: number;
  ignoreTrailingSpace?: boolean;
  className?: string;
}

const ROW = { same: "", add: "bg-emerald-50", del: "bg-red-50" } as const;
const MARK = { same: " ", add: "+", del: "−" } as const;
const SR = { same: "", add: "追加: ", del: "削除: " } as const;
const NUM =
  "w-10 select-none border-r border-slate-200 px-2 text-right align-top text-slate-400";

function Code({ line }: { line: DiffLine | null }) {
  if (!line) return <td colSpan={2} className="bg-slate-50" />;
  return (
    <>
      <td
        aria-hidden
        className={[
          "w-5 select-none pl-2 align-top",
          line.type === "add"
            ? "text-emerald-700"
            : line.type === "del"
              ? "text-red-700"
              : "text-slate-300",
        ].join(" ")}
      >
        {MARK[line.type]}
      </td>
      <td className="whitespace-pre pr-4 align-top">
        {SR[line.type] && <span className="sr-only">{SR[line.type]}</span>}
        {line.text || " "}
      </td>
    </>
  );
}

export function CodeDiff({
  oldCode,
  newCode,
  oldTitle = "変更前",
  newTitle = "変更後",
  view,
  defaultView = "split",
  onViewChange,
  context,
  ignoreTrailingSpace = false,
  className = "",
}: CodeDiffProps) {
  const [inner, setInner] = useState<DiffView>(defaultView);
  const [opened, setOpened] = useState<Set<number>>(new Set());
  const mode = view ?? inner;
  const lines = diffLines(oldCode, newCode, { ignoreTrailingSpace });
  const stats = diffStats(lines);
  const rows = mode === "split" ? splitRows(lines) : null;
  const changed = rows
    ? rows.map((r) => r.left?.type !== "same")
    : lines.map((l) => l.type !== "same");
  const folds = context === undefined ? [] : foldRanges(changed, context);
  const count = changed.length;

  const setView = (v: DiffView) => {
    if (view === undefined) setInner(v);
    setOpened(new Set());
    onViewChange?.(v);
  };

  const body: React.ReactNode[] = [];
  for (let i = 0; i < count;) {
    const f = folds.find(([s]) => s === i);
    if (f && !opened.has(f[0])) {
      body.push(
        <tr key={`f${i}`} className="bg-slate-50">
          <td colSpan={mode === "split" ? 6 : 4} className="px-2 py-0.5">
            <button
              type="button"
              onClick={() => setOpened((o) => new Set(o).add(f[0]))}
              className="rounded px-2 text-[11px] text-blue-700 hover:bg-blue-50"
            >
              変更のない {f[1] - f[0]} 行を表示
            </button>
          </td>
        </tr>,
      );
      i = f[1];
      continue;
    }
    if (rows) {
      const r = rows[i];
      body.push(
        <tr key={i}>
          <td
            className={[NUM, r.left ? ROW[r.left.type] : "bg-slate-50"].join(
              " ",
            )}
          >
            {r.left?.oldNo ?? ""}
          </td>
          <Code line={r.left} />
          <td
            className={[
              NUM,
              "border-l",
              r.right ? ROW[r.right.type] : "bg-slate-50",
            ].join(" ")}
          >
            {r.right?.newNo ?? ""}
          </td>
          <Code line={r.right} />
        </tr>,
      );
    } else {
      const l = lines[i];
      body.push(
        <tr key={i} className={ROW[l.type]}>
          <td className={NUM}>{l.oldNo ?? ""}</td>
          <td className={NUM}>{l.newNo ?? ""}</td>
          <Code line={l} />
        </tr>,
      );
    }
    i++;
  }

  return (
    <div
      className={[
        "overflow-hidden rounded-lg border border-slate-200 bg-white",
        className,
      ].join(" ")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs">
        <p className="text-slate-700">
          <span className="font-medium text-emerald-700">+{stats.added}</span>{" "}
          <span className="font-medium text-red-700">−{stats.removed}</span>
          <span className="sr-only">
            （追加 {stats.added} 行、削除 {stats.removed} 行）
          </span>
        </p>
        <div
          role="group"
          aria-label="差分の表示方法"
          className="inline-flex rounded-md border border-slate-300 bg-white p-0.5"
        >
          {(
            [
              ["split", "並べて表示"],
              ["unified", "まとめて表示"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={mode === v}
              onClick={() => setView(v)}
              className={[
                "rounded px-2.5 py-0.5",
                mode === v
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono text-xs leading-5 text-slate-800">
          <caption className="sr-only">{`${oldTitle} と ${newTitle} の差分（${mode === "split" ? "並べて表示" : "まとめて表示"}）`}</caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-left font-sans text-[11px] text-slate-600">
            {mode === "split" ? (
              <tr>
                <th scope="col" colSpan={3} className="px-2 py-1 font-medium">
                  {oldTitle}
                </th>
                <th
                  scope="col"
                  colSpan={3}
                  className="border-l border-slate-200 px-2 py-1 font-medium"
                >
                  {newTitle}
                </th>
              </tr>
            ) : (
              <tr>
                <th scope="col" className="px-2 py-1 font-medium">
                  <span className="sr-only">{oldTitle}の行</span>
                  <span aria-hidden>前</span>
                </th>
                <th scope="col" className="px-2 py-1 font-medium">
                  <span className="sr-only">{newTitle}の行</span>
                  <span aria-hidden>後</span>
                </th>
                <th scope="col" colSpan={2} className="px-2 py-1 font-medium">
                  {oldTitle} → {newTitle}
                </th>
              </tr>
            )}
          </thead>
          <tbody>{body}</tbody>
        </table>
      </div>
    </div>
  );
}
