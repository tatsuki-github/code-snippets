import { useState } from "react";
import type { Snippet, SnippetDetail as Detail } from "../../../shared/snippet";
import { ReuseSummary } from "./ReuseFields";
import { SnippetPreview } from "../SnippetPreview";
import { Highlight, themes } from "prism-react-renderer";
import { FiStar, FiCopy, FiEdit2, FiTrash2, FiLayers } from "react-icons/fi";
const prismLang = (l: string) =>
  (
    ({
      shell: "clike",
      bash: "clike",
      powershell: "clike",
      java: "clike",
      csharp: "clike",
      php: "clike",
      ruby: "clike",
      docker: "plain",
      toml: "plain",
      scss: "css",
      html: "markup",
      rust: "rust",
      kotlin: "kotlin",
    }) as Record<string, string>
  )[l] || l;
type Props = {
  current: Detail | null;
  loading: boolean;
  edit: (s: Snippet) => void;
  star: (s: Snippet) => Promise<void>;
  remove: (s: Snippet) => Promise<void>;
  copy: (code: string) => Promise<void>;
  copyGuide: (id: string) => Promise<void>;
};
export function SnippetDetail({
  current,
  loading,
  edit,
  star,
  remove,
  copy,
  copyGuide,
}: Props) {
  const [view, setView] = useState<"code" | "preview">("code");
  const [file, setFile] = useState(0);
  return (
    <section className="detail" aria-busy={loading}>
      {loading && <p role="status">読み込んでいます…</p>}
      {current ? (
        <>
          <div className="detail-header">
            <div>
              <div className="eyebrow">SNIPPET DETAIL</div>
              <h2>{current.title}</h2>
              <p>{current.description || "説明はありません"}</p>
              <div className="chips">
                {current.technologies.map((t) => (
                  <span key={t}>{t}</span>
                ))}
                {current.tags.map((t) => (
                  <span key={t}># {t}</span>
                ))}
              </div>
            </div>
            <button
              className={"icon-btn " + (current.favorite ? "starred" : "")}
              title="お気に入り"
              onClick={() => void star(current)}
            >
              <FiStar />
            </button>
          </div>
          <p className="verification-status">
            検証記録:{" "}
            {current.verificationStatus === "current"
              ? "登録コードに対する記録あり（詳細は導入ガイド参照）"
              : current.verificationStatus === "stale"
                ? "コード・利用条件の変更後に再検証が必要"
                : "未確認"}
          </p>
          <ReuseSummary value={current.reuse} />
          <button
            className="ai-guide-button"
            onClick={() => void copyGuide(current.id)}
          >
            <FiCopy /> AI向け導入ガイドをコピー
          </button>
          <div className="view-switch" role="group" aria-label="表示切り替え">
            <button
              aria-pressed={view === "code"}
              onClick={() => setView("code")}
            >
              コード
            </button>
            <button
              aria-pressed={view === "preview"}
              onClick={() => setView("preview")}
            >
              プレビュー
            </button>
          </div>
          {view === "preview" ? (
            <SnippetPreview
              key={current.id + current.revision}
              files={current.files}
            />
          ) : (
            <div className="code-box">
              <div className="code-head">
                <div className="tabs">
                  {current.files.map((f, i) => (
                    <button
                      className={file === i ? "on" : ""}
                      key={i}
                      onClick={() => setFile(i)}
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
                <button
                  className="copy"
                  onClick={() => void copy(current.files[file]?.code || "")}
                >
                  <FiCopy /> コピー
                </button>
              </div>
              <Highlight
                theme={themes.nightOwl}
                code={current.files[file]?.code || ""}
                language={
                  prismLang(
                    current.files[file]?.language || "typescript",
                  ) as "typescript"
                }
              >
                {({
                  className,
                  style,
                  tokens,
                  getLineProps,
                  getTokenProps,
                }) => (
                  <pre className={className} style={style}>
                    {tokens.map((line, i) => (
                      <div key={i} {...getLineProps({ line })}>
                        <span className="line-num">{i + 1}</span>
                        {line.map((token, j) => (
                          <span key={j} {...getTokenProps({ token })} />
                        ))}
                      </div>
                    ))}
                  </pre>
                )}
              </Highlight>
            </div>
          )}
          <div className="detail-actions">
            <span>
              最終更新 {new Date(current.updatedAt).toLocaleDateString("ja-JP")}
            </span>
            <button onClick={() => edit(current)}>
              <FiEdit2 /> 編集
            </button>
            <button
              onClick={() => {
                const x = structuredClone(current);
                x.id = "";
                x.title += " のコピー";
                edit(x);
              }}
            >
              <FiCopy /> 複製
            </button>
            <button className="danger" onClick={() => void remove(current)}>
              <FiTrash2 /> 削除
            </button>
          </div>
        </>
      ) : (
        <div className="empty detail-empty">
          <div className="empty-icon">
            <FiLayers />
          </div>
          <strong>スニペットを選択</strong>
          <p>一覧から選ぶと、ここに詳細が表示されます。</p>
        </div>
      )}
    </section>
  );
}
