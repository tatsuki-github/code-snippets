/**
 * FileInput / FileButton — 見た目を整えたファイル選択欄（選んだ名前の表示・クリア）と、任意のボタンからのファイル選択
 *
 * 設計参考: Mantine FileInput・FileButton, daisyUI File Input
 * - 本物の <input type="file"> は隠し、ボタン（ラベル付け可）から click() で開く。name を付ければフォーム送信にも乗る
 * - 選んだファイル名を欄に出し（多い時は「他 N 件」）、合計サイズも添える。clearable で × から選び直せる
 * - accept / multiple / maxSize（超えたら onReject）に対応。required や error は aria-required / aria-invalid で伝える
 * - FileButton は (props) => ボタン の render prop。同じファイルを選び直しても onChange が来るよう毎回値を空にし、resetRef も渡せる
 */

import {
  ChangeEvent,
  ReactNode,
  RefObject,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

/** バイト数を読みやすく */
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

/** 選んだファイル名の表示（max 件まで名前を出し、残りは「他 N 件」） */
export function formatFileNames(files: { name: string }[], max = 2): string {
  if (files.length === 0) return "";
  const shown = files
    .slice(0, max)
    .map((f) => f.name)
    .join(", ");
  return files.length > max ? `${shown} 他 ${files.length - max} 件` : shown;
}

/** maxSize を超えるものを分ける */
export function splitBySize<T extends { size: number }>(
  files: T[],
  maxSize?: number,
): { accepted: T[]; rejected: T[] } {
  if (!maxSize) return { accepted: files, rejected: [] };
  return {
    accepted: files.filter((f) => f.size <= maxSize),
    rejected: files.filter((f) => f.size > maxSize),
  };
}

export interface FileInputProps {
  label?: ReactNode;
  description?: ReactNode;
  placeholder?: string;
  accept?: string;
  multiple?: boolean;
  name?: string;
  value?: File[];
  defaultValue?: File[];
  onChange?: (files: File[]) => void;
  /** 大きすぎるなどで受け付けなかったファイル */
  onReject?: (files: File[]) => void;
  maxSize?: number;
  clearable?: boolean;
  disabled?: boolean;
  required?: boolean;
  error?: ReactNode;
  className?: string;
}

export function FileInput({
  label,
  description,
  placeholder = "ファイルを選択",
  accept,
  multiple = false,
  name,
  value,
  defaultValue = [],
  onChange,
  onReject,
  maxSize,
  clearable = true,
  disabled = false,
  required = false,
  error,
  className = "",
}: FileInputProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [inner, setInner] = useState<File[]>(defaultValue);
  const files = value ?? inner;
  const commit = (next: File[]) => {
    if (value === undefined) setInner(next);
    onChange?.(next);
  };
  const handle = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    const { accepted, rejected } = splitBySize(picked, maxSize);
    if (rejected.length) onReject?.(rejected);
    commit(multiple ? accepted : accepted.slice(0, 1));
  };
  const clear = () => {
    if (inputRef.current) inputRef.current.value = "";
    commit([]);
  };
  const total = files.reduce((s, f) => s + f.size, 0);
  const describedBy =
    [description && `${id}-desc`, error && `${id}-err`]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className={`w-full space-y-1 text-sm ${className}`}>
      {label && (
        <label
          htmlFor={`${id}-btn`}
          className="block font-medium text-slate-800"
        >
          {label}
          {required && (
            <span aria-hidden="true" className="ml-0.5 text-red-600">
              *
            </span>
          )}
        </label>
      )}
      {description && (
        <p id={`${id}-desc`} className="text-xs text-slate-500">
          {description}
        </p>
      )}
      <div
        className={`flex items-center overflow-hidden rounded-md border bg-white ${error ? "border-red-500" : "border-slate-300"} ${disabled ? "opacity-50" : ""} focus-within:ring-2 focus-within:ring-indigo-200`}
      >
        <button
          id={`${id}-btn`}
          type="button"
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          onClick={() => inputRef.current?.click()}
          className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left outline-none disabled:cursor-not-allowed"
        >
          <span
            aria-hidden="true"
            className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
          >
            参照
          </span>
          <span
            className={`truncate ${files.length ? "text-slate-800" : "text-slate-400"}`}
          >
            {files.length ? formatFileNames(files) : placeholder}
          </span>
          {files.length > 0 && (
            <span className="ml-auto shrink-0 text-xs text-slate-400">
              {formatBytes(total)}
            </span>
          )}
        </button>
        {clearable && files.length > 0 && !disabled && (
          <button
            type="button"
            aria-label="選択を解除"
            onClick={clear}
            className="mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-100"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        name={name}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={handle}
      />
      {error && (
        <p id={`${id}-err`} className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export interface FileButtonProps {
  children: (props: { onClick: () => void; disabled?: boolean }) => ReactNode;
  onChange: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  name?: string;
  /** 外から選択を空にする関数を受け取る */
  resetRef?: RefObject<(() => void) | null>;
}

export function FileButton({
  children,
  onChange,
  accept,
  multiple = false,
  disabled = false,
  name,
  resetRef,
}: FileButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reset = () => {
    if (inputRef.current) inputRef.current.value = "";
  };
  useImperativeHandle(resetRef, () => reset);
  return (
    <>
      {children({ onClick: () => inputRef.current?.click(), disabled })}
      <input
        ref={inputRef}
        type="file"
        name={name}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e) => {
          onChange(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </>
  );
}
