/**
 * InlineEdit — 表示中のテキストをその場で編集する（一覧の名前変更・見出しの編集など）
 *
 * 設計参考: Atlassian Inline edit, Notion のタイトル編集
 * - クリック / Enter / F2 で編集開始、Enter（複数行は Ctrl/⌘+Enter）で保存、Esc で取り消し、フォーカスを外すと保存
 * - onSave が Promise を返す場合は保存中表示。失敗したら編集状態のまま入力を残してエラーを出す
 * - validate でエラーメッセージを返すと保存しない。値が変わっていなければ onSave を呼ばない
 */

import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";

interface InlineEditProps {
  value: string;
  onSave: (value: string) => void | Promise<void>;
  label: string;
  multiline?: boolean;
  placeholder?: string;
  validate?: (value: string) => string | null;
  className?: string;
}

export function InlineEdit({ value, onSave, label, multiline = false, placeholder = "未入力", validate, className = "" }: InlineEditProps) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const viewRef = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);
  const returnFocus = useRef(false);

  useEffect(() => () => void (mounted.current = false), []);
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);
  useEffect(() => {
    if (editing) {
      // select() だけではフォーカスが移らないので、先に focus する
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    else if (returnFocus.current) {
      returnFocus.current = false;
      viewRef.current?.focus();
    }
  }, [editing]);

  const start = () => {
    setDraft(value);
    setError("");
    setEditing(true);
  };

  const cancel = () => {
    returnFocus.current = true;
    setEditing(false);
    setError("");
  };

  const save = async (keepFocus: boolean) => {
    if (saving) return;
    const next = multiline ? draft.replace(/\s+$/, "") : draft.trim();
    const problem = validate?.(next) ?? null;
    if (problem) return setError(problem);
    if (next === value) {
      returnFocus.current = keepFocus;
      return setEditing(false);
    }
    setSaving(true);
    try {
      await onSave(next);
      if (!mounted.current) return;
      returnFocus.current = keepFocus;
      setEditing(false);
      setError("");
    } catch (e) {
      if (mounted.current) setError(e instanceof Error && e.message ? e.message : "保存できませんでした");
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void save(true);
    }
  };

  if (!editing)
    return (
      <button
        ref={viewRef}
        type="button"
        onClick={start}
        onKeyDown={(e) => e.key === "F2" && start()}
        aria-label={`${label}: ${value || placeholder}（クリックで編集）`}
        className={`group -mx-1 rounded px-1 text-left hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${multiline ? "whitespace-pre-wrap" : ""} ${value ? "text-slate-900" : "text-slate-400"} ${className}`}
      >
        {value || placeholder}
        <span aria-hidden className="ml-1 text-xs text-slate-300 opacity-0 group-hover:opacity-100">✎</span>
      </button>
    );

  const common = {
    id,
    ref: inputRef,
    value: draft,
    disabled: saving,
    "aria-label": label,
    "aria-invalid": !!error || undefined,
    "aria-describedby": error ? `${id}-err` : `${id}-help`,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onKeyDown,
    onBlur: () => void save(false),
    className: `w-full rounded border px-2 py-1 text-sm focus:outline-none focus:ring-2 ${error ? "border-red-400 focus:ring-red-500" : "border-blue-400 focus:ring-blue-500"}`,
  };
  return (
    <div className={className}>
      {multiline ? <textarea rows={3} {...common} /> : <input {...common} />}
      <p id={`${id}-help`} className="mt-0.5 text-xs text-slate-400">
        {saving ? "保存中…" : multiline ? "Ctrl+Enter で保存・Esc で取り消し" : "Enter で保存・Esc で取り消し"}
      </p>
      {error && (
        <p id={`${id}-err`} role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
