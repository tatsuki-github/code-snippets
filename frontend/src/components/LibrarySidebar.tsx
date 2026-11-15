import type { SnippetSummary } from "../../../shared/snippet";
import { FiStar, FiLayers } from "react-icons/fi";
type Props = {
  items: SnippetSummary[];
  technologies: [string, number][];
  categories: string[];
  favorite: boolean;
  setFavorite: (value: boolean) => void;
  category: string;
  setCategory: (value: string) => void;
  technology: string;
  setTechnology: (value: string) => void;
  tag: string;
  setTag: (value: string) => void;
};
export function LibrarySidebar({
  items,
  technologies,
  categories,
  favorite,
  setFavorite,
  category,
  setCategory,
  technology,
  setTechnology,
  tag,
  setTag,
}: Props) {
  return (
    <aside>
      <div className="side-label">ライブラリ</div>
      <button
        className={
          !favorite && category === "すべて" && technology === "すべて" && !tag
            ? "active"
            : ""
        }
        onClick={() => {
          setFavorite(false);
          setCategory("すべて");
          setTechnology("すべて");
          setTag("");
        }}
      >
        <FiLayers /> すべて <span>{items.length}</span>
      </button>
      <button
        className={favorite ? "active" : ""}
        onClick={() => setFavorite(!favorite)}
      >
        <FiStar /> お気に入り
      </button>
      <div className="side-label">テクノロジー</div>
      {technologies.map(([t, n]) => (
        <button
          key={t}
          className={technology === t ? "active" : ""}
          onClick={() => setTechnology(technology === t ? "すべて" : t)}
        >
          <i className="dot" /> {t} <span>{n}</span>
        </button>
      ))}
      <div className="side-label">カテゴリ</div>
      {categories.map((c) => (
        <button
          key={c}
          className={category === c ? "active" : ""}
          onClick={() => setCategory(category === c ? "すべて" : c)}
        >
          <span className="hash">#</span> {c}
        </button>
      ))}
      <div className="side-label">タグ</div>
      {Array.from(new Set(items.flatMap((x) => x.tags)))
        .sort()
        .map((t) => (
          <button
            key={t}
            className={tag === t ? "active" : ""}
            onClick={() => setTag(tag === t ? "" : t)}
          >
            <span className="hash">#</span> {t}
          </button>
        ))}
      <div className="sidebar-foot">
        LOCAL LIBRARY <span>●</span>
        <br />
        あなたのコードを、あなたの場所に。
      </div>
    </aside>
  );
}
