/**
 * FileDropzone — ドラッグ＆ドロップ / クリックで選択するファイル入力
 *
 * 設計参考: Material UI Dropzone 系, Vuetify v-file-upload
 * - accept / 最大サイズ / 最大件数を検証し、拒否理由を表示
 * - キーボードでも開ける（Enter / Space）
 */

import { DragEvent, KeyboardEvent, useRef, useState } from "react";

interface FileDropzoneProps {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  maxSizeMB?: number;
  maxFiles?: number;
  disabled?: boolean;
  className?: string;
}

function matchesAccept(file: File, accept?: string): boolean {
  if (!accept) return true;
  return accept.split(",").map((s) => s.trim().toLowerCase()).some((rule) => {
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
    if (rule.endsWith("/*")) return file.type.startsWith(rule.slice(0, -1));
    return file.type === rule;
  });
}

export function FileDropzone({
  onFiles,
  accept,
  multiple = true,
  maxSizeMB,
  maxFiles,
  disabled,
  className = "",
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  function handle(list: FileList | null) {
    if (!list) return;
    const ok: File[] = [];
    const errs: string[] = [];
    for (const f of Array.from(list)) {
      if (!matchesAccept(f, accept)) errs.push(`${f.name}: 対応していない形式です`);
      else if (maxSizeMB !== undefined && f.size > maxSizeMB * 1024 * 1024) errs.push(`${f.name}: ${maxSizeMB}MB を超えています`);
      else if (maxFiles !== undefined && ok.length >= maxFiles) errs.push(`${f.name}: 最大 ${maxFiles} 件までです`);
      else ok.push(f);
    }
    setErrors(errs);
    if (ok.length) onFiles(multiple ? ok : ok.slice(0, 1));
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!disabled) handle(e.dataTransfer.files);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inputRef.current?.click();
    }
  }

  return (
    <div className={className}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={onKeyDown}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={[
          "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2",
          dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-slate-400",
          disabled ? "cursor-not-allowed opacity-50" : "",
        ].join(" ")}
      >
        <span aria-hidden="true" className="mb-2 text-3xl text-slate-400">⬆</span>
        <p className="text-sm font-medium text-slate-700">ファイルをドロップ、またはクリックして選択</p>
        <p className="mt-1 text-xs text-slate-500">
          {[accept, maxSizeMB !== undefined ? `1ファイル ${maxSizeMB}MB まで` : ""].filter(Boolean).join(" / ")}
        </p>
        <input
          ref={inputRef}
          type="file"
          hidden
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(e) => {
            handle(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="mt-2 space-y-1 text-sm text-red-600">
          {errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
