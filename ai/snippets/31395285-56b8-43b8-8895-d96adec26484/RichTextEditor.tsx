/**
 * RichTextEditor — contentEditable を使った簡易リッチテキスト入力（ツールバー付き、onChange で HTML を返す）
 *
 * 設計参考: Mantine RichTextEditor, Tiptap（StarterKit の操作一式）
 * - 太字・斜体・下線・取り消し線・見出し（H2/H3）・箇条書き・番号付き・引用・リンク／解除・書式クリア。Ctrl/⌘+B/I/U も効く
 * - document.execCommand があれば使い、無い環境（jsdom など）では Range を直接操作する簡易版に切り替える（存在確認してから呼ぶ）
 * - 貼り付けは常にプレーンテキスト化。onChange に渡す HTML は sanitizeHtml（許可タグだけ残し、属性は a[href] の安全な URL だけ）を通す
 * - ツールバーは role="toolbar"（矢印キーで移動・aria-pressed で現在の書式）。リンクは window.prompt を使わず欄内の入力欄で指定する
 */

import {
  FormEvent,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/* ---------------- サニタイズ（DOM を使わないので SSR でも動く） ---------------- */

const ALLOWED = new Set([
  "p",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "strike",
  "del",
  "h1",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "code",
  "pre",
  "div",
]);
const DROP_WITH_CONTENT = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "template",
  "svg",
  "math",
  "head",
  "title",
  "textarea",
  "select",
  "button",
]);
const VOID = new Set([
  "br",
  "img",
  "hr",
  "input",
  "meta",
  "link",
  "source",
  "wbr",
  "area",
  "base",
  "col",
  "embed",
  "param",
  "track",
]);

/** リンク先として安全か（http/https/mailto/tel、または相対・ページ内） */
export function isSafeUrl(url: string): boolean {
  // eslint-disable-next-line no-control-regex
  const u = url.replace(/[\u0000- \u007f]/g, "").toLowerCase();
  if (!u) return false;
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(u);
  if (!scheme) return true; // 相対パス・#・?
  return ["http", "https", "mailto", "tel"].includes(scheme[1]);
}

/** 入力されたリンク先を整える（スキームが無いドメイン風の文字列は https:// を補う）。危険なら null */
export function normalizeLinkUrl(input: string): string | null {
  const t = input.trim();
  if (!t) return null;
  const withScheme =
    /^[a-z][a-z0-9+.-]*:/i.test(t) || /^[/#?.]/.test(t)
      ? t
      : /^[^\s/]+\.[^\s/]+/.test(t)
        ? `https://${t}`
        : t;
  return isSafeUrl(withScheme) ? withScheme : null;
}

const escapeText = (s: string) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s: string) =>
  s
    .replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");

function readHref(attrs: string): string | null {
  const m = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs);
  if (!m) return null;
  const raw = (m[1] ?? m[2] ?? m[3] ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&#0*58;|&colon;/gi, ":");
  return isSafeUrl(raw) ? raw : null;
}

/** 許可したタグだけを残す簡易サニタイザー。属性は a の href（安全な URL）だけ。閉じ忘れは補う */
export function sanitizeHtml(html: string): string {
  const src = html.replace(/<!--[\s\S]*?-->/g, "");
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  const out: string[] = [];
  const stack: string[] = [];
  let drop: { tag: string; depth: number } | null = null;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(src))) {
    const text = src.slice(last, m.index);
    last = tagRe.lastIndex;
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    const attrs = m[3] ?? "";
    if (drop) {
      if (tag === drop.tag)
        drop.depth += closing ? -1 : /\/\s*$/.test(attrs) ? 0 : 1;
      if (drop.depth <= 0) drop = null;
      continue;
    }
    if (text) out.push(escapeText(text));
    if (DROP_WITH_CONTENT.has(tag)) {
      if (!closing && !/\/\s*$/.test(attrs)) drop = { tag, depth: 1 };
      continue;
    }
    if (!ALLOWED.has(tag)) continue;
    if (VOID.has(tag)) {
      if (!closing) out.push(`<${tag}>`);
      continue;
    }
    if (closing) {
      const at = stack.lastIndexOf(tag);
      if (at < 0) continue;
      while (stack.length > at) out.push(`</${stack.pop()}>`);
      continue;
    }
    if (tag === "a") {
      const href = readHref(attrs);
      out.push(
        href
          ? `<a href="${escapeAttr(href)}" rel="noopener noreferrer">`
          : "<a>",
      );
    } else {
      out.push(`<${tag}>`);
    }
    stack.push(tag);
  }
  if (!drop) {
    const rest = src.slice(last);
    if (rest) out.push(escapeText(rest));
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  return out.join("");
}

/** 文字が無い（タグと空白・&nbsp; だけ）か */
export function isEmptyHtml(html: string): boolean {
  return (
    html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;| /g, "")
      .trim() === ""
  );
}

/* ---------------- 書式の操作 ---------------- */

export type EditorCommand =
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "h2"
  | "h3"
  | "bulletList"
  | "orderedList"
  | "blockquote"
  | "link"
  | "unlink"
  | "clear";

const INLINE: Partial<
  Record<EditorCommand, { exec: string; tag: string; match: string[] }>
> = {
  bold: { exec: "bold", tag: "strong", match: ["B", "STRONG"] },
  italic: { exec: "italic", tag: "em", match: ["I", "EM"] },
  underline: { exec: "underline", tag: "u", match: ["U"] },
  strike: { exec: "strikeThrough", tag: "s", match: ["S", "STRIKE", "DEL"] },
};

const BLOCK_TAGS = [
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "BLOCKQUOTE",
  "LI",
  "PRE",
];

function exec(command: string, value?: string): boolean {
  if (
    typeof document === "undefined" ||
    typeof document.execCommand !== "function"
  )
    return false;
  try {
    return document.execCommand(command, false, value);
  } catch {
    return false;
  }
}

function rangeIn(root: HTMLElement): Range | null {
  const sel = typeof window !== "undefined" ? window.getSelection() : null;
  if (!sel || sel.rangeCount === 0) return null;
  const r = sel.getRangeAt(0);
  return root.contains(r.commonAncestorContainer) ? r : null;
}

function closestIn(
  node: Node | null,
  root: HTMLElement,
  names: string[],
): HTMLElement | null {
  let n: Node | null = node;
  while (n && n !== root) {
    if (n.nodeType === 1 && names.includes((n as HTMLElement).tagName))
      return n as HTMLElement;
    n = n.parentNode;
  }
  return null;
}

/** 選択位置の書式（祖先要素から判定するので execCommand の有無に関係なく使える） */
export function activeFormats(
  root: HTMLElement,
  node: Node | null,
): Set<EditorCommand> {
  const s = new Set<EditorCommand>();
  for (const [cmd, def] of Object.entries(INLINE))
    if (def && closestIn(node, root, def.match)) s.add(cmd as EditorCommand);
  if (closestIn(node, root, ["H2"])) s.add("h2");
  if (closestIn(node, root, ["H3"])) s.add("h3");
  if (closestIn(node, root, ["UL"])) s.add("bulletList");
  if (closestIn(node, root, ["OL"])) s.add("orderedList");
  if (closestIn(node, root, ["BLOCKQUOTE"])) s.add("blockquote");
  if (closestIn(node, root, ["A"])) s.add("link");
  return s;
}

function selectContents(el: Node) {
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  r.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(r);
}

/** フォーカスで選択範囲が消える環境があるので、選択を覚えておいてフォーカス後に戻す */
function focusKeepingSelection(root: HTMLElement) {
  const saved = rangeIn(root)?.cloneRange() ?? null;
  if (document.activeElement !== root) root.focus();
  const sel = window.getSelection();
  if (saved && sel && !rangeIn(root)?.toString() && saved.toString()) {
    sel.removeAllRanges();
    sel.addRange(saved);
  }
}

function unwrap(el: HTMLElement) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

function replaceTag(el: HTMLElement, tag: string): HTMLElement {
  const next = document.createElement(tag);
  while (el.firstChild) next.appendChild(el.firstChild);
  el.parentNode?.replaceChild(next, el);
  return next;
}

/** 選択位置を含むブロック（無ければ選択位置の行を p で包んで作る） */
function currentBlock(root: HTMLElement, range: Range): HTMLElement {
  const found = closestIn(range.startContainer, root, BLOCK_TAGS);
  if (found) return found;
  const p = document.createElement("p");
  let top: Node = range.startContainer;
  while (top.parentNode && top.parentNode !== root) top = top.parentNode;
  if (top === root) {
    while (root.firstChild) p.appendChild(root.firstChild);
    root.appendChild(p);
  } else {
    root.insertBefore(p, top);
    p.appendChild(top);
  }
  return p;
}

/** execCommand が無い環境向けの簡易実装 */
function fallback(root: HTMLElement, cmd: EditorCommand, value?: string) {
  const range = rangeIn(root);
  if (!range) return;
  const inline = INLINE[cmd];
  if (inline || cmd === "link") {
    const existing = closestIn(
      range.commonAncestorContainer,
      root,
      inline ? inline.match : ["A"],
    );
    if (existing && cmd !== "link") {
      unwrap(existing);
      return;
    }
    if (range.collapsed) return;
    const el = document.createElement(inline ? inline.tag : "a");
    if (cmd === "link" && value) el.setAttribute("href", value);
    el.appendChild(range.extractContents());
    range.insertNode(el);
    selectContents(el);
    return;
  }
  if (cmd === "unlink") {
    const a = closestIn(range.commonAncestorContainer, root, ["A"]);
    if (a) unwrap(a);
    return;
  }
  if (cmd === "clear") {
    const text = range.toString();
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    for (const tag of [
      "STRONG",
      "B",
      "EM",
      "I",
      "U",
      "S",
      "STRIKE",
      "DEL",
      "A",
    ]) {
      const inside = closestIn(node, root, [tag]);
      if (inside) unwrap(inside);
    }
    const block = closestIn(node, root, [
      "H1",
      "H2",
      "H3",
      "H4",
      "BLOCKQUOTE",
      "PRE",
    ]);
    if (block) replaceTag(block, "p");
    return;
  }
  const block = currentBlock(root, range);
  if (cmd === "h2" || cmd === "h3" || cmd === "blockquote") {
    const tag = cmd === "blockquote" ? "BLOCKQUOTE" : cmd.toUpperCase();
    selectContents(
      replaceTag(block, block.tagName === tag ? "p" : tag.toLowerCase()),
    );
    return;
  }
  if (cmd === "bulletList" || cmd === "orderedList") {
    const want = cmd === "bulletList" ? "UL" : "OL";
    const list = closestIn(block, root, ["UL", "OL"]);
    if (list && list.tagName === want) {
      // 同じ種類ならリストを外して段落に戻す
      for (const li of Array.from(list.children))
        replaceTag(li as HTMLElement, "p");
      unwrap(list);
      return;
    }
    if (list) {
      replaceTag(list, want.toLowerCase());
      return;
    }
    const ul = document.createElement(want.toLowerCase());
    block.parentNode?.insertBefore(ul, block);
    const li = replaceTag(block, "li");
    ul.appendChild(li);
    selectContents(li);
  }
}

/** 1 つの書式を当てる（execCommand → 無ければ簡易実装） */
export function runEditorCommand(
  root: HTMLElement,
  cmd: EditorCommand,
  value?: string,
) {
  const range = rangeIn(root);
  const formats = activeFormats(root, range ? range.startContainer : null);
  const inline = INLINE[cmd];
  let ok = false;
  if (inline) ok = exec(inline.exec);
  else if (cmd === "h2" || cmd === "h3" || cmd === "blockquote")
    ok = exec("formatBlock", formats.has(cmd) ? "<p>" : `<${cmd}>`);
  else if (cmd === "bulletList") ok = exec("insertUnorderedList");
  else if (cmd === "orderedList") ok = exec("insertOrderedList");
  else if (cmd === "link" && value) ok = exec("createLink", value);
  else if (cmd === "unlink") ok = exec("unlink");
  else if (cmd === "clear" && exec("removeFormat")) {
    exec("unlink");
    exec("formatBlock", "<p>");
    ok = true;
  }
  if (!ok) fallback(root, cmd, value);
}

const CONTROLS: {
  cmd: EditorCommand;
  label: string;
  icon: ReactNode;
  shortcut?: string;
}[] = [
  { cmd: "bold", label: "太字", icon: <b>B</b>, shortcut: "Ctrl+B" },
  {
    cmd: "italic",
    label: "斜体",
    icon: <i className="font-serif">I</i>,
    shortcut: "Ctrl+I",
  },
  { cmd: "underline", label: "下線", icon: <u>U</u>, shortcut: "Ctrl+U" },
  { cmd: "strike", label: "取り消し線", icon: <s>S</s> },
  { cmd: "h2", label: "見出し 2", icon: "H2" },
  { cmd: "h3", label: "見出し 3", icon: "H3" },
  { cmd: "bulletList", label: "箇条書き", icon: "•≡" },
  { cmd: "orderedList", label: "番号付きリスト", icon: "1≡" },
  { cmd: "blockquote", label: "引用", icon: "❝" },
  { cmd: "link", label: "リンク", icon: "🔗" },
  { cmd: "unlink", label: "リンク解除", icon: "⛓̸" },
  { cmd: "clear", label: "書式をクリア", icon: "T̸" },
];

export interface RichTextEditorProps {
  defaultValue?: string;
  /** 制御する場合の HTML（外から変わったときだけ書き換える） */
  value?: string;
  onChange?: (html: string) => void;
  placeholder?: string;
  "aria-label"?: string;
  /** 表示するボタン（省略時は全部） */
  controls?: EditorCommand[];
  minHeight?: number;
  className?: string;
}

export function RichTextEditor({
  defaultValue = "",
  value,
  onChange,
  placeholder = "本文を入力…",
  "aria-label": ariaLabel = "本文",
  controls,
  minHeight = 140,
  className,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [initialHtml] = useState(() => sanitizeHtml(value ?? defaultValue));
  const [empty, setEmpty] = useState(() => isEmptyHtml(initialHtml));
  const [formats, setFormats] = useState<Set<EditorCommand>>(() => new Set());
  const [focusIdx, setFocusIdx] = useState(0);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState(false);
  const savedRange = useRef<Range | null>(null);
  const lastEmitted = useRef(initialHtml);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const shown = controls
    ? CONTROLS.filter((c) => controls.includes(c.cmd))
    : CONTROLS;

  const emit = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = sanitizeHtml(el.innerHTML);
    setEmpty(isEmptyHtml(html));
    lastEmitted.current = html;
    onChangeRef.current?.(html);
  };

  const refreshFormats = () => {
    const el = editorRef.current;
    if (!el) return;
    const r = rangeIn(el);
    if (r) setFormats(activeFormats(el, r.startContainer));
  };

  // 外から value が変わったときだけ中身を差し替える（入力中のカーソルを壊さない）
  useEffect(() => {
    const el = editorRef.current;
    if (!el || value === undefined || value === lastEmitted.current) return;
    const clean = sanitizeHtml(value);
    el.innerHTML = clean;
    lastEmitted.current = clean;
    setEmpty(isEmptyHtml(clean));
  }, [value]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onSel = () => refreshFormats();
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  function apply(cmd: EditorCommand) {
    const el = editorRef.current;
    if (!el) return;
    if (cmd === "link") {
      const r = rangeIn(el);
      savedRange.current = r ? r.cloneRange() : null;
      const a = r ? closestIn(r.commonAncestorContainer, el, ["A"]) : null;
      setLinkUrl(a?.getAttribute("href") ?? "");
      setLinkError(false);
      setLinkOpen(true);
      return;
    }
    focusKeepingSelection(el);
    runEditorCommand(el, cmd);
    emit();
    refreshFormats();
  }

  function submitLink(e: FormEvent) {
    e.preventDefault();
    const el = editorRef.current;
    const url = normalizeLinkUrl(linkUrl);
    if (!el || !url) {
      setLinkError(true);
      return;
    }
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRange.current) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
    runEditorCommand(el, "link", url);
    setLinkOpen(false);
    emit();
    refreshFormats();
  }

  function onToolbarKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const n = shown.length;
    let next = -1;
    if (e.key === "ArrowRight") next = (focusIdx + 1) % n;
    else if (e.key === "ArrowLeft") next = (focusIdx - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    setFocusIdx(next);
    btnRefs.current[next]?.focus();
  }

  function onEditorKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    const cmd: EditorCommand | null =
      k === "b"
        ? "bold"
        : k === "i"
          ? "italic"
          : k === "u"
            ? "underline"
            : null;
    if (!cmd) return;
    e.preventDefault();
    apply(cmd);
  }

  function insertPlainText(text: string) {
    const el = editorRef.current;
    if (!el) return;
    if (exec("insertText", text)) return;
    const r = rangeIn(el);
    if (!r) {
      el.appendChild(document.createTextNode(text));
      return;
    }
    r.deleteContents();
    const frag = document.createDocumentFragment();
    text.split(/\r?\n/).forEach((line, i) => {
      if (i > 0) frag.appendChild(document.createElement("br"));
      frag.appendChild(document.createTextNode(line));
    });
    const lastNode = frag.lastChild;
    r.insertNode(frag);
    if (lastNode) {
      r.setStartAfter(lastNode);
      r.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  }

  return (
    <div
      className={cx(
        "overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500",
        className,
      )}
    >
      <style>{`.rte-content h2{font-size:1.25rem;font-weight:700;margin:.5em 0}.rte-content h3{font-size:1.1rem;font-weight:600;margin:.5em 0}.rte-content p{margin:.25em 0}.rte-content ul{list-style:disc;padding-left:1.5em}.rte-content ol{list-style:decimal;padding-left:1.5em}.rte-content blockquote{border-left:3px solid #cbd5e1;padding-left:.75em;color:#475569;margin:.5em 0}.rte-content a{color:#1d4ed8;text-decoration:underline}`}</style>
      <div
        role="toolbar"
        aria-label="書式"
        onKeyDown={onToolbarKeyDown}
        className="flex flex-wrap gap-0.5 border-b border-slate-200 bg-slate-50 p-1"
      >
        {shown.map((c, i) => {
          const pressed =
            c.cmd !== "unlink" && c.cmd !== "clear"
              ? formats.has(c.cmd)
              : undefined;
          return (
            <button
              key={c.cmd}
              ref={(el) => {
                btnRefs.current[i] = el;
              }}
              type="button"
              aria-label={c.label}
              title={c.shortcut ? `${c.label}（${c.shortcut}）` : c.label}
              aria-pressed={pressed}
              tabIndex={i === focusIdx ? 0 : -1}
              onMouseDown={(e) => e.preventDefault()}
              onFocus={() => setFocusIdx(i)}
              onClick={() => apply(c.cmd)}
              className={cx(
                "flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-sm text-slate-700 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                pressed && "bg-slate-200 text-slate-900",
              )}
            >
              <span aria-hidden="true">{c.icon}</span>
            </button>
          );
        })}
      </div>
      {linkOpen && (
        <form
          onSubmit={submitLink}
          className="flex items-center gap-2 border-b border-slate-200 bg-white px-2 py-1.5"
        >
          <input
            autoFocus
            type="text"
            inputMode="url"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setLinkOpen(false);
                editorRef.current?.focus();
              }
            }}
            aria-label="リンク先の URL"
            aria-invalid={linkError || undefined}
            placeholder="https://example.com"
            className={cx(
              "min-w-0 flex-1 rounded border px-2 py-1 text-sm focus:outline-none focus:ring-1",
              linkError
                ? "border-red-400 focus:ring-red-400"
                : "border-slate-300 focus:ring-blue-500",
            )}
          />
          <button
            type="submit"
            className="rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700"
          >
            適用
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
          >
            キャンセル
          </button>
          {linkError && (
            <span role="alert" className="text-xs text-red-600">
              使えない URL です
            </span>
          )}
        </form>
      )}
      <div className="relative">
        {empty && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-2 text-sm text-slate-400"
          >
            {placeholder}
          </span>
        )}
        <div
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          aria-placeholder={placeholder}
          contentEditable
          spellCheck
          dangerouslySetInnerHTML={{ __html: initialHtml }}
          onInput={emit}
          onKeyDown={onEditorKeyDown}
          onKeyUp={refreshFormats}
          onMouseUp={refreshFormats}
          onPaste={(e) => {
            e.preventDefault();
            insertPlainText(e.clipboardData.getData("text/plain"));
            emit();
          }}
          className="rte-content px-3 py-2 text-sm leading-relaxed text-slate-800 focus:outline-none"
          style={{ minHeight }}
        />
      </div>
    </div>
  );
}
