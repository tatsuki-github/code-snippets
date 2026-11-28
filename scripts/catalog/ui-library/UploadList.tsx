/**
 * UploadList — アップロード中・済みのファイル一覧（進捗バー・成功／失敗・再試行・削除・画像サムネイル）
 *
 * 設計参考: Ant Design Upload（file list / picture / picture-card）
 * - listType: "text"（1 行ずつ）/ "picture"（左にサムネイル）/ "picture-card"（正方形カードのグリッド）
 * - アップロード中は role="progressbar" の進捗、失敗はエラー文と「再試行」、どの状態でも「削除」できる
 * - 状態は色だけでなく文言・アイコンでも示し、件数の要約（summarizeUploads）を aria-live で読み上げる
 * - 画像はサムネイル URL があれば表示し、無ければ拡張子入りの枠を出す。大きさ表示は formatBytes
 */

import { ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type UploadStatus = "uploading" | "done" | "error";

export interface UploadFile {
  uid: string;
  name: string;
  /** バイト数 */
  size?: number;
  status: UploadStatus;
  /** 0〜100（uploading のとき） */
  percent?: number;
  /** サムネイル画像の URL（data URI / object URL など） */
  thumbUrl?: string;
  error?: string;
}

/** 1536 → "1.5 KB" */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} ${units[i]}`;
}

/** 拡張子（大文字）。無ければ空文字 */
export function fileExtension(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toUpperCase() : "";
}

export function isImageFile(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(name);
}

export function summarizeUploads(files: UploadFile[]) {
  const s = { uploading: 0, done: 0, error: 0 };
  for (const f of files) s[f.status]++;
  return s;
}

/** 読み上げ用の要約文 */
export function uploadSummaryText(files: UploadFile[]): string {
  const s = summarizeUploads(files);
  const parts = [
    s.uploading && `アップロード中 ${s.uploading} 件`,
    s.done && `完了 ${s.done} 件`,
    s.error && `失敗 ${s.error} 件`,
  ].filter(Boolean);
  return parts.length ? parts.join("、") : "ファイルはありません";
}

const clampPct = (n: number | undefined) =>
  Math.min(100, Math.max(0, Math.round(n ?? 0)));

export interface UploadListProps {
  files: UploadFile[];
  listType?: "text" | "picture" | "picture-card";
  onRetry?: (file: UploadFile) => void;
  onRemove?: (file: UploadFile) => void;
  onPreview?: (file: UploadFile) => void;
  "aria-label"?: string;
  /** 一覧の後ろに置く中身（picture-card の「追加」ボタンなど） */
  children?: ReactNode;
  className?: string;
}

function Thumb({ file, large }: { file: UploadFile; large?: boolean }) {
  const ext = fileExtension(file.name);
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 font-semibold text-slate-500",
        large ? "size-full text-sm" : "size-12 text-[10px]",
        file.status === "error" && "border-red-200 bg-red-50 text-red-500",
      )}
    >
      {file.thumbUrl && isImageFile(file.name) ? (
        <img src={file.thumbUrl} alt="" className="size-full object-cover" />
      ) : (
        ext || "FILE"
      )}
    </span>
  );
}

function StatusText({ file }: { file: UploadFile }) {
  if (file.status === "uploading")
    return (
      <span className="text-slate-500">
        アップロード中 {clampPct(file.percent)}%
      </span>
    );
  if (file.status === "error")
    return (
      <span className="text-red-600">
        <span aria-hidden="true">⚠ </span>
        {file.error ?? "アップロードに失敗しました"}
      </span>
    );
  return (
    <span className="text-emerald-600">
      <span aria-hidden="true">✓ </span>完了
    </span>
  );
}

function Progress({ file }: { file: UploadFile }) {
  const pct = clampPct(file.percent);
  return (
    <span
      role="progressbar"
      aria-label={`${file.name} の進捗`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="block h-1 w-full overflow-hidden rounded-full bg-slate-200"
    >
      <span
        className="block h-full rounded-full bg-blue-500 transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: `${pct}%` }}
      />
    </span>
  );
}

const actionBtn =
  "rounded px-2 py-1 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

export function UploadList({
  files,
  listType = "text",
  onRetry,
  onRemove,
  onPreview,
  "aria-label": ariaLabel = "アップロードしたファイル",
  children,
  className,
}: UploadListProps) {
  const summary = (
    <p className="sr-only" aria-live="polite">
      {uploadSummaryText(files)}
    </p>
  );

  if (listType === "picture-card") {
    return (
      <div className={className}>
        {summary}
        <ul
          aria-label={ariaLabel}
          className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3"
        >
          {files.map((f) => (
            <li
              key={f.uid}
              data-status={f.status}
              className={cx(
                "group relative aspect-square rounded-lg border bg-white p-1.5",
                f.status === "error" ? "border-red-300" : "border-slate-200",
              )}
            >
              <Thumb file={f} large />
              {f.status === "uploading" && (
                <span className="absolute inset-1.5 flex flex-col items-center justify-center gap-1 rounded-md bg-white/85 px-2 text-xs text-slate-600">
                  <span>{clampPct(f.percent)}%</span>
                  <Progress file={f} />
                </span>
              )}
              <span className="sr-only">
                {f.name}、<StatusText file={f} />
              </span>
              <span className="absolute inset-x-1.5 bottom-1.5 flex justify-center gap-1 rounded-b-md bg-slate-900/70 py-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none">
                {onPreview && f.status === "done" && (
                  <button
                    type="button"
                    aria-label={`${f.name} を表示`}
                    onClick={() => onPreview(f)}
                    className={cx(actionBtn, "text-white hover:bg-white/20")}
                  >
                    表示
                  </button>
                )}
                {onRetry && f.status === "error" && (
                  <button
                    type="button"
                    aria-label={`${f.name} を再試行`}
                    onClick={() => onRetry(f)}
                    className={cx(actionBtn, "text-white hover:bg-white/20")}
                  >
                    再試行
                  </button>
                )}
                {onRemove && (
                  <button
                    type="button"
                    aria-label={`${f.name} を削除`}
                    onClick={() => onRemove(f)}
                    className={cx(actionBtn, "text-white hover:bg-white/20")}
                  >
                    削除
                  </button>
                )}
              </span>
            </li>
          ))}
          {children && <li className="aspect-square">{children}</li>}
        </ul>
      </div>
    );
  }

  return (
    <div className={className}>
      {summary}
      <ul aria-label={ariaLabel} className="space-y-2">
        {files.map((f) => (
          <li
            key={f.uid}
            data-status={f.status}
            className={cx(
              "flex items-center gap-3 rounded-lg border px-3 py-2",
              f.status === "error"
                ? "border-red-200 bg-red-50/50"
                : "border-slate-200 bg-white",
            )}
          >
            {listType === "picture" ? (
              <Thumb file={f} />
            ) : (
              <span aria-hidden="true" className="text-slate-400">
                📄
              </span>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                {onPreview && f.status === "done" ? (
                  <button
                    type="button"
                    onClick={() => onPreview(f)}
                    className="truncate text-left font-medium text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {f.name}
                  </button>
                ) : (
                  <span className="truncate font-medium text-slate-800">
                    {f.name}
                  </span>
                )}
                {f.size !== undefined && (
                  <span className="shrink-0 text-xs text-slate-400">
                    {formatBytes(f.size)}
                  </span>
                )}
              </div>
              {f.status === "uploading" && <Progress file={f} />}
              <p className="text-xs">
                <StatusText file={f} />
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              {onRetry && f.status === "error" && (
                <button
                  type="button"
                  aria-label={`${f.name} を再試行`}
                  onClick={() => onRetry(f)}
                  className={cx(actionBtn, "text-blue-700 hover:bg-blue-50")}
                >
                  再試行
                </button>
              )}
              {onRemove && (
                <button
                  type="button"
                  aria-label={`${f.name} を削除`}
                  onClick={() => onRemove(f)}
                  className={cx(actionBtn, "text-slate-500 hover:bg-slate-100")}
                >
                  削除
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
