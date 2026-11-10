import { useEffect, useRef, useState } from "react";
import type { Snippet } from "../../../shared/snippet";
import { ReuseFields } from "./ReuseFields";
import { FiPlus, FiTrash2, FiX } from "react-icons/fi";
type Props = {
  initial: Snippet;
  categories: string[];
  technologies: [string, number][];
  busy: boolean;
  error: string;
  onSave: (draft: Snippet) => Promise<void>;
  onClose: () => void;
};
export function SnippetEditor({
  initial,
  categories,
  technologies,
  busy,
  error,
  onSave,
  onClose,
}: Props) {
  const [draft, setDraft] = useState(() => structuredClone(initial));
  const [tagsText, setTagsText] = useState(initial.tags.join(", "));
  const dialog = useRef<HTMLDialogElement>(null);
  function close() {
    if (!busy && confirm("編集内容を破棄しますか？")) onClose();
  }
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current!;
    element.showModal();
    return () => {
      element.close();
      previous?.focus();
    };
  }, []);
  useEffect(() => {
    const fn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, []);
  return (
    <dialog
      ref={dialog}
      className="editor-dialog"
      aria-labelledby="editor-title"
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const controls = Array.from(
          dialog.current!.querySelectorAll<HTMLElement>(
            'button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex="0"]',
          ),
        ).filter((element) => element.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1);
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          void onSave({
            ...draft,
            tags: tagsText
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
          });
        }}
      >
        <div className="modal-head">
          <div>
            <div className="eyebrow">
              {draft.id ? "EDIT SNIPPET" : "NEW SNIPPET"}
            </div>
            <h2 id="editor-title">
              {draft.id ? "スニペットを編集" : "新しいスニペット"}
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="編集を閉じる"
            disabled={busy}
            onClick={close}
          >
            <FiX />
          </button>
        </div>
        <div className="form-body">
          {error && <p role="alert">{error}</p>}
          <label>
            タイトル <em>必須</em>
            <input
              required
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="例: useDebounce"
            />
          </label>
          <label>
            説明
            <textarea
              rows={2}
              value={draft.description}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value })
              }
              placeholder="どんなときに使うコードですか？"
            />
          </label>
          <div className="form-row">
            <label>
              カテゴリ
              <select
                value={draft.category}
                onChange={(e) =>
                  setDraft({ ...draft, category: e.target.value })
                }
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              タグ <small>カンマ区切り</small>
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="hooks, debounce"
              />
            </label>
          </div>
          <fieldset className="technology-fields">
            <legend>テクノロジー</legend>
            <div className="checks">
              {Array.from(
                new Set([
                  "React",
                  "TypeScript",
                  ...technologies.map(([t]) => t),
                  ...draft.technologies,
                ]),
              ).map((t) => (
                <label key={t}>
                  <input
                    type="checkbox"
                    checked={draft.technologies.includes(t)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        technologies: e.target.checked
                          ? [...draft.technologies, t]
                          : draft.technologies.filter((x) => x !== t),
                      })
                    }
                  />
                  {t}
                </label>
              ))}
            </div>
          </fieldset>
          <ReuseFields
            value={draft.reuse}
            onChange={(reuse) => setDraft({ ...draft, reuse })}
          />
          <div className="files-title">
            コードファイル{" "}
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  files: [
                    ...draft.files,
                    {
                      name: "",
                      language: "typescript",
                      code: "",
                      role: "implementation",
                    },
                  ],
                })
              }
            >
              <FiPlus /> ファイル追加
            </button>
          </div>
          {draft.files.map((f, i) => (
            <div className="file-form" key={i}>
              <div className="form-row">
                <label>
                  ファイル名
                  <input
                    required
                    value={f.name}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        files: draft.files.map((x, j) =>
                          i === j ? { ...x, name: e.target.value } : x,
                        ),
                      })
                    }
                  />
                </label>
                <label>
                  役割
                  <select
                    value={f.role}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        files: draft.files.map((x, j) =>
                          i === j
                            ? { ...x, role: e.target.value as typeof f.role }
                            : x,
                        ),
                      })
                    }
                  >
                    {["implementation", "example", "preview", "test"].map(
                      (x) => (
                        <option key={x}>{x}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  言語
                  <select
                    value={f.language}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        files: draft.files.map((x, j) =>
                          i === j ? { ...x, language: e.target.value } : x,
                        ),
                      })
                    }
                  >
                    <option value="typescript">TypeScript / TSX</option>
                    <option value="javascript">JavaScript / JSX</option>
                    <option value="css">CSS</option>
                    <option value="json">JSON</option>
                    <option value="markup">HTML</option>
                    <option value="python">Python</option>
                    <option value="sql">SQL</option>
                    <option value="shell">Shell</option>
                    <option value="powershell">PowerShell</option>
                    <option value="go">Go</option>
                    <option value="yaml">YAML</option>
                    <option value="docker">Dockerfile</option>
                    <option value="rust">Rust</option>
                    <option value="java">Java</option>
                    <option value="kotlin">Kotlin</option>
                    <option value="ruby">Ruby</option>
                    <option value="php">PHP</option>
                    <option value="csharp">C#</option>
                    <option value="swift">Swift</option>
                    <option value="c">C</option>
                    <option value="cpp">C++</option>
                    <option value="toml">TOML</option>
                    <option value="scss">SCSS</option>
                    <option value="markdown">Markdown</option>
                  </select>
                </label>
                {draft.files.length > 1 && (
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        files: draft.files.filter((_, j) => i !== j),
                      })
                    }
                  >
                    <FiTrash2 />
                  </button>
                )}
              </div>
              <textarea
                className="code-input"
                rows={9}
                spellCheck={false}
                value={f.code}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    files: draft.files.map((x, j) =>
                      i === j ? { ...x, code: e.target.value } : x,
                    ),
                  })
                }
                placeholder="コードを入力..."
              />
            </div>
          ))}
        </div>
        <div className="modal-foot">
          <button type="button" disabled={busy} onClick={close}>
            キャンセル
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "保存中..." : "保存する"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
