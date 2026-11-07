/**
 * TagInput — Enter / カンマで確定するタグ入力
 *
 * 設計参考: Vuetify v-combobox(chips, multiple), Material UI Autocomplete(freeSolo, multiple)
 * - Backspace で最後のタグを削除、重複と空文字は無視、貼り付けのカンマ区切りに対応
 */

import { ClipboardEvent, KeyboardEvent, useId, useState } from "react";

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  label?: string;
  placeholder?: string;
  maxTags?: number;
  validate?: (tag: string) => boolean;
  className?: string;
}

export function TagInput({
  value,
  onChange,
  label,
  placeholder = "入力して Enter",
  maxTags,
  validate,
  className = "",
}: TagInputProps) {
  const id = useId();
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    const parts = raw.split(/[,、\n]/).map((s) => s.trim()).filter(Boolean);
    const next = [...value];
    for (const p of parts) {
      if (next.includes(p) || (validate && !validate(p))) continue;
      if (maxTags !== undefined && next.length >= maxTags) break;
      next.push(p);
    }
    if (next.length !== value.length) onChange(next);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return; // 日本語入力の変換確定の Enter でタグを追加しない
    if ((e.key === "Enter" || e.key === ",") && draft.trim()) {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text");
    if (/[,、\n]/.test(text)) {
      e.preventDefault();
      add(text);
    }
  }

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
        </label>
      )}
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 py-1.5 shadow-sm focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500">
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            {tag}
            <button
              type="button"
              aria-label={`${tag} を削除`}
              onClick={() => onChange(value.filter((t) => t !== tag))}
              className="rounded-full px-0.5 text-blue-400 hover:text-blue-700 focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-500"
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          placeholder={value.length === 0 ? placeholder : ""}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => draft.trim() && add(draft)}
          className="min-w-[8rem] flex-1 border-0 bg-transparent py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
        />
      </div>
      {maxTags !== undefined && (
        <p className="mt-1 text-right text-xs text-slate-400">
          {value.length}/{maxTags}
        </p>
      )}
    </div>
  );
}
