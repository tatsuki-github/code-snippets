import { FiPlus, FiSearch, FiDownload, FiCode } from "react-icons/fi";
export function LibraryHeader({
  query,
  onQueryChange,
  newSnippet,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  newSnippet: () => void;
}) {
  return (
    <header>
      <div className="brand">
        <span className="brand-icon">
          <FiCode />
        </span>
        <span>
          snippet<span className="brand-accent">.</span>
          <small>YOUR CODE LIBRARY</small>
        </span>
      </div>
      <div className="search">
        <FiSearch />
        <input
          aria-label="スニペットを検索"
          placeholder="スニペットを検索..."
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
          }}
        />
      </div>
      <a
        className="icon-btn export"
        href="/api/export"
        title="JSONをエクスポート"
      >
        <FiDownload />
      </a>
      <button className="primary" onClick={newSnippet}>
        <FiPlus /> 新規作成
      </button>
    </header>
  );
}
