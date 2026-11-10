import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FiX } from "react-icons/fi";
import { defaultReuse, type Snippet } from "../../shared/snippet";
import { libraryApi } from "./api";
import { useSnippetLibrary } from "./useSnippetLibrary";
import { LibraryHeader } from "./components/LibraryHeader";
import { LibrarySidebar } from "./components/LibrarySidebar";
import { SnippetList } from "./components/SnippetList";
import { SnippetDetail } from "./components/SnippetDetail";
import { SnippetEditor } from "./components/SnippetEditor";
const blank = (): Snippet => ({
  schemaVersion: 2,
  reuse: defaultReuse(),
  provenance: [],
  id: "",
  title: "",
  description: "",
  technologies: ["TypeScript"],
  category: "Utilities",
  tags: [],
  files: [
    {
      name: "index.ts",
      language: "typescript",
      code: "",
      role: "implementation",
    },
  ],
  favorite: false,
  createdAt: "",
  updatedAt: "",
  revision: 1,
});
export function App() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const [favorite, setFavorite] = useState(false),
    [category, setCategory] = useState("すべて"),
    [technology, setTechnology] = useState("すべて"),
    [tag, setTag] = useState(""),
    [order, setOrder] = useState("relevance");
  const library = useSnippetLibrary(query, {
    favorite,
    category,
    technology,
    tag,
    order,
  });
  const { items, list, selected, setSelected, current, error, setError } =
    library;
  const [draft, setDraft] = useState<Snippet | null>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const technologies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of items)
      for (const t of s.technologies) counts.set(t, (counts.get(t) || 0) + 1);
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [items]);
  const categories = Array.from(
    new Set([
      "Hooks",
      "Components",
      "Types",
      "Utilities",
      ...items.map((s) => s.category),
    ]),
  ).filter(Boolean);
  const edit = (s: Snippet) => {
    setError("");
    setDraft(structuredClone(s));
  };
  async function save(s: Snippet) {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await libraryApi.save(s);
      library.upsert(saved);
      setDraft(null);
      setError("");
      setNotice("保存しました");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(s: Snippet) {
    if (!confirm(`「${s.title}」を削除しますか？`)) return;
    try {
      await libraryApi.remove(s);
      library.forget(s.id);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function star(s: Snippet) {
    try {
      library.upsert(await libraryApi.save({ ...s, favorite: !s.favorite }));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setNotice("コピーしました");
    } catch {
      setError("コピーできませんでした");
    }
  }
  async function copyGuide(id: string) {
    try {
      await copy((await libraryApi.guide(id)).markdown);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const newSnippet = () => edit(blank());
  return (
    <div className="app">
      <LibraryHeader
        query={query}
        onQueryChange={(value) => {
          const next = new URLSearchParams(params);
          value ? next.set("q", value) : next.delete("q");
          setParams(next, { replace: true });
        }}
        newSnippet={newSnippet}
      />
      {(error || notice) && (
        <div
          role={error ? "alert" : "status"}
          className={"toast " + (error ? "error" : "")}
          onClick={() => {
            setError("");
            setNotice("");
          }}
        >
          {error || notice} <FiX />
        </div>
      )}
      <div className="layout">
        <LibrarySidebar
          {...{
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
          }}
        />
        <main>
          <div className="intro">
            <div>
              <div className="eyebrow">YOUR WORKSPACE / LIBRARY</div>
              <h1>
                スニペット<span>ライブラリ</span>
              </h1>
              <p>よく使うコードを、いつでもすぐそばに。</p>
            </div>
            <div className="count">
              <strong>{items.length.toString().padStart(2, "0")}</strong>
              <span>TOTAL SNIPPETS</span>
            </div>
          </div>
          <div className="content">
            <SnippetList
              {...{ items, list, selected, order, setOrder, newSnippet }}
              onSelect={setSelected}
              loading={library.searchLoading}
            />
            <SnippetDetail
              key={current ? current.id + ":" + current.revision : "empty"}
              current={current}
              loading={library.detailLoading}
              {...{ edit, star, remove, copy, copyGuide }}
            />
          </div>
        </main>
      </div>
      {draft && (
        <SnippetEditor
          initial={draft}
          {...{ categories, technologies, busy, error }}
          onSave={save}
          onClose={() => setDraft(null)}
        />
      )}
    </div>
  );
}
