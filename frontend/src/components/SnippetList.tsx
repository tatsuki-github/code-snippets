import type { SnippetSummary } from "../../../shared/snippet";
import { FiPlus, FiStar, FiCode } from "react-icons/fi";
type Props = {
  items: SnippetSummary[];
  list: SnippetSummary[];
  selected: string;
  order: string;
  setOrder: (value: string) => void;
  onSelect: (id: string) => void;
  newSnippet: () => void;
  loading: boolean;
};
export function SnippetList({
  items,
  list,
  selected,
  order,
  setOrder,
  onSelect,
  newSnippet,
  loading,
}: Props) {
  return (
    <section className="list" aria-busy={loading}>
      {loading && <p role="status">検索しています…</p>}
      <div className="section-title">
        <div>
          <strong>スニペット一覧</strong>
          <small>{list.length} 件のスニペット</small>
        </div>
        <select
          aria-label="並び順"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="relevance">関連度順</option>
          <option value="updated">更新順</option>
          <option value="title">タイトル順</option>
        </select>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">
            <FiCode />
          </div>
          <strong>
            {items.length
              ? "見つかりませんでした"
              : "まだスニペットがありません"}
          </strong>
          <p>
            {items.length
              ? "検索条件を変えてお試しください。"
              : "最初のスニペットを追加しましょう。"}
          </p>
          {!items.length && (
            <button className="primary" onClick={newSnippet}>
              <FiPlus /> 新規作成
            </button>
          )}
        </div>
      ) : (
        list.map((s) => (
          <button
            className={"snippet-card " + (selected === s.id ? "selected" : "")}
            key={s.id}
            onClick={() => {
              onSelect(s.id);
              if (window.matchMedia("(max-width:1180px)").matches)
                setTimeout(
                  () =>
                    document
                      .querySelector(".detail")
                      ?.scrollIntoView({ block: "start" }),
                  0,
                );
            }}
          >
            <div className="card-top">
              <span className="file-icon">
                <FiCode />
              </span>
              <span className="card-category">{s.category}</span>
              {s.favorite && <FiStar className="starred" />}
            </div>
            <strong>{s.title}</strong>
            <p>{s.description || "説明はありません"}</p>
            <div className="chips">
              {s.technologies.map((t) => (
                <span key={t}>{t}</span>
              ))}
              {s.tags.slice(0, 2).map((t) => (
                <span key={t}># {t}</span>
              ))}
            </div>
          </button>
        ))
      )}
    </section>
  );
}
