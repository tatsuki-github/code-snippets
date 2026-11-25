/**
 * Mentions — 「@」で人、「#」でタグなどの候補を出して差し込める複数行入力（コメント欄・チャット）
 *
 * 設計参考: Ant Design Mentions, Mantine/Tiptap のメンション入力
 * - カーソル直前の「@xxx」（空白・改行を含まない）を検出して候補を絞り込む
 * - 候補は ↑↓ で移動、Enter / Tab で確定、Esc で閉じる。IME 変換中の Enter では確定しない
 * - 確定すると「@名前 」に置き換え、カーソルをその直後へ移す
 * - 候補リストは入力欄の下に出す（カーソル位置への追従はしない。行の折り返しで位置がずれるため）
 * - extractMentions で本文から差し込まれた名前を取り出せる（通知先の決定などに使う）
 */

import { KeyboardEvent, TextareaHTMLAttributes, useId, useRef, useState } from "react";

export interface MentionOption {
  value: string;
  label?: string;
  description?: string;
}

/** カーソル直前のトリガーを探す。見つからなければ null */
export function findTrigger(text: string, caret: number, triggers: string[]): { trigger: string; start: number; query: string } | null {
  const before = text.slice(0, caret);
  for (let i = before.length - 1; i >= 0; i--) {
    const ch = before[i];
    if (/\s/.test(ch)) return null;
    if (triggers.includes(ch)) {
      // 「mail@example」のように直前が文字なら対象外（行頭か空白の直後だけ）
      if (i > 0 && !/\s/.test(before[i - 1])) return null;
      return { trigger: ch, start: i, query: before.slice(i + 1) };
    }
  }
  return null;
}

export function insertMention(text: string, start: number, caret: number, insert: string): { text: string; caret: number } {
  const after = text.slice(caret).replace(/^\S*/, ""); // 打ちかけの続きも置き換える
  const piece = `${insert} `;
  return { text: text.slice(0, start) + piece + after.replace(/^ /, ""), caret: start + piece.length };
}

/** 本文中の「@名前」を、候補にあるものだけ重複なしで取り出す */
export function extractMentions(text: string, options: MentionOption[], trigger = "@"): string[] {
  const names = [...options].map((o) => o.value).sort((a, b) => b.length - a.length); // 長い名前を優先
  const found = new Set<string>();
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== trigger || (i > 0 && !/\s/.test(text[i - 1]))) continue;
    const hit = names.find((n) => text.startsWith(n, i + 1) && (i + 1 + n.length === text.length || /\s/.test(text[i + 1 + n.length])));
    if (hit) found.add(hit);
  }
  return [...found];
}

interface MentionsProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> {
  value: string;
  onChange: (value: string) => void;
  /** トリガー文字ごとの候補 */
  sources: Record<string, MentionOption[]>;
  maxSuggestions?: number;
}

export function Mentions({ value, onChange, sources, maxSuggestions = 8, className = "", onKeyDown, ...rest }: MentionsProps) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const [match, setMatch] = useState<ReturnType<typeof findTrigger>>(null);
  const [active, setActive] = useState(0);

  const list = match
    ? (sources[match.trigger] ?? [])
        .filter((o) => {
          const q = match.query.toLowerCase();
          return o.value.toLowerCase().includes(q) || (o.label ?? "").toLowerCase().includes(q);
        })
        .slice(0, maxSuggestions)
    : [];
  const open = !!match && list.length > 0;

  function detect(el: HTMLTextAreaElement) {
    const m = findTrigger(el.value, el.selectionStart ?? el.value.length, Object.keys(sources));
    setMatch(m);
    setActive(0);
  }

  function pick(o: MentionOption) {
    if (!match || !ref.current) return;
    const caret = ref.current.selectionStart ?? value.length;
    const next = insertMention(value, match.start, caret, `${match.trigger}${o.value}`);
    onChange(next.text);
    setMatch(null);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(next.caret, next.caret);
    });
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (open && !composing.current && !e.nativeEvent.isComposing) {
      if (e.key === "ArrowDown") setActive((a) => (a + 1) % list.length);
      else if (e.key === "ArrowUp") setActive((a) => (a - 1 + list.length) % list.length);
      else if (e.key === "Enter" || e.key === "Tab") pick(list[active]);
      else if (e.key === "Escape") setMatch(null);
      else return onKeyDown?.(e);
      e.preventDefault();
      return;
    }
    onKeyDown?.(e);
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={value}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-o${active}` : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          detect(e.target);
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={(e) => ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key) && detect(e.currentTarget)}
        onClick={(e) => detect(e.currentTarget)}
        onBlur={() => setTimeout(() => setMatch(null), 100)}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={(e) => {
          composing.current = false;
          detect(e.currentTarget);
        }}
        className={["min-h-24 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200", className].join(" ")}
        {...rest}
      />
      <ul id={`${id}-list`} role="listbox" hidden={!open} className="absolute left-0 z-50 mt-1 max-h-60 w-64 overflow-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg">
        {list.map((o, i) => (
          <li
            key={o.value}
            id={`${id}-o${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => {
              e.preventDefault(); // textarea のフォーカスを保つ
              pick(o);
            }}
            onMouseEnter={() => setActive(i)}
            className={["cursor-pointer rounded px-2 py-1.5 text-sm", i === active ? "bg-blue-50 text-blue-900" : "text-slate-700"].join(" ")}
          >
            <span className="font-medium">
              {match?.trigger}
              {o.label ?? o.value}
            </span>
            {o.description && <span className="ml-2 text-xs text-slate-500">{o.description}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
