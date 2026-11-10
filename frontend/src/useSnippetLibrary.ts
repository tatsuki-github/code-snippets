import { useCallback, useEffect, useRef, useState } from "react";
import {
  snippetSummary,
  type SnippetDetail,
  type SnippetSummary,
} from "../../shared/snippet";
import {
  filterSnippets,
  sortSnippets,
  type ListFilters,
} from "../../shared/snippet-list";
import { libraryApi } from "./api";
export function useSnippetLibrary(query: string, filters: ListFilters) {
  const [items, setItems] = useState<SnippetSummary[]>([]);
  const [selected, setSelected] = useState("");
  const [current, setCurrent] = useState<SnippetDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [results, setResults] = useState<{ key: string; ids: string[] } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [generation, refresh] = useState(0);
  const detailGeneration = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    void libraryApi
      .list(controller.signal)
      .then(setItems)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const request = ++detailGeneration.current;
    const controller = new AbortController();
    setCurrent(null);
    if (!selected) {
      setDetailLoading(false);
      return () => controller.abort();
    }
    setDetailLoading(true);
    void libraryApi
      .detail(selected, controller.signal)
      .then((value) => {
        if (request === detailGeneration.current) setCurrent(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (request === detailGeneration.current) setDetailLoading(false);
      });
    return () => {
      controller.abort();
      detailGeneration.current++;
    };
  }, [selected]);
  const params = new URLSearchParams({
    q: query,
    ...filters,
    favorite: String(filters.favorite),
  });
  const searchParams = params.toString();
  const key = `${generation}:${searchParams}`;
  useEffect(() => {
    if (!query.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void libraryApi
        .query(new URLSearchParams(searchParams), controller.signal)
        .then((ids) => {
          if (!controller.signal.aborted) setResults({ key, ids });
        })
        .catch((e) => {
          if (!controller.signal.aborted) {
            setError(e.message);
            setResults({ key, ids: [] });
          }
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, query, searchParams]);
  const upsert = useCallback((snippet: SnippetDetail) => {
    detailGeneration.current++;
    setItems((previous) => [
      ...previous.filter((s) => s.id !== snippet.id),
      snippetSummary(snippet),
    ]);
    setCurrent(snippet);
    setSelected(snippet.id);
    setDetailLoading(false);
    setResults(null);
    refresh((n) => n + 1);
  }, []);
  const forget = (id: string) => {
    detailGeneration.current++;
    setItems((previous) => previous.filter((s) => s.id !== id));
    setSelected("");
    setCurrent(null);
    setResults(null);
    refresh((n) => n + 1);
  };
  const byId = new Map(items.map((item) => [item.id, item]));
  const list = query.trim()
    ? results?.key === key
      ? results.ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
      : []
    : sortSnippets(filterSnippets(items, filters), filters.order);
  return {
    items,
    list,
    selected,
    setSelected,
    current,
    detailLoading,
    searchLoading: !!query.trim() && results?.key !== key,
    error,
    setError,
    upsert,
    forget,
  };
}
