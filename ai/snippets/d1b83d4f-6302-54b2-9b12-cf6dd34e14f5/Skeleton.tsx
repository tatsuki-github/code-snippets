/**
 * Skeleton — スケルトンローディング（コンテンツ形状を模したプレースホルダー）
 *
 * 設計原則（Refactoring UI）:
 * - ローディング中もレイアウトを維持し、がたつきをなくす
 * - shimmer アニメーションで「読み込み中」を直感的に伝える
 * - 実際のコンポーネントと同じ形状のプリセットを用意
 */

import { HTMLAttributes } from "react";

interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  /** 角丸 */
  rounded?: boolean | "full";
  width?: string;
  height?: string;
}

export function Skeleton({
  rounded = true,
  width,
  height,
  className = "",
  style,
  ...props
}: SkeletonProps) {
  const roundedClass =
    rounded === "full" ? "rounded-full" : rounded ? "rounded-md" : "rounded-none";

  return (
    <div
      aria-hidden="true"
      className={[
        "animate-pulse bg-slate-200",
        roundedClass,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ width, height, ...style }}
      {...props}
    />
  );
}

// ================================================================
// プリセット: よく使うスケルトンパターン
// ================================================================

/** テキスト行のスケルトン（複数行対応）*/
export function SkeletonText({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={["space-y-2", className].filter(Boolean).join(" ")} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          height="1rem"
          width={i === lines - 1 ? "65%" : "100%"}
        />
      ))}
    </div>
  );
}

/** カードのスケルトン */
export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div
      className={[
        "rounded-xl border border-slate-200 bg-white p-5 space-y-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-hidden="true"
    >
      {/* 画像 */}
      <Skeleton height="10rem" width="100%" />
      {/* タイトル */}
      <Skeleton height="1.25rem" width="70%" />
      {/* テキスト */}
      <SkeletonText lines={2} />
      {/* フッター */}
      <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
        <Skeleton rounded="full" height="2rem" width="2rem" />
        <Skeleton height="0.875rem" width="6rem" />
      </div>
    </div>
  );
}

/** テーブル行のスケルトン */
export function SkeletonTable({
  rows = 5,
  columns = 4,
  className = "",
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div
      className={[
        "rounded-lg border border-slate-200 overflow-hidden",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-hidden="true"
    >
      {/* ヘッダー */}
      <div className="bg-slate-50 px-4 py-3 flex gap-4">
        {Array.from({ length: columns }, (_, i) => (
          <Skeleton key={i} height="0.75rem" width={`${100 / columns}%`} />
        ))}
      </div>
      {/* 行 */}
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          className="border-t border-slate-100 px-4 py-3 flex gap-4 items-center"
        >
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton
              key={c}
              height="0.875rem"
              width={c === columns - 1 ? "10%" : `${90 / (columns - 1)}%`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// 使用例:
// // 個別
// <Skeleton height="2rem" width="12rem" />
// <Skeleton rounded="full" height="3rem" width="3rem" />
//
// // プリセット
// <SkeletonCard />
// <SkeletonText lines={4} />
// <SkeletonTable rows={5} columns={4} />
//
// // isLoading での切り替え
// {isLoading ? <SkeletonCard /> : <Card>...</Card>}
