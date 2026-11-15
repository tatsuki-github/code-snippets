import type {
  Snippet,
  SnippetDetail,
  SnippetSummary,
} from "../../shared/snippet";
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch("/api" + path, options);
  if (!response.ok) {
    // プロキシや落ちたサーバーは JSON 以外（HTML・空）を返すことがある
    const body: unknown = await response.json().catch(() => null);
    const message =
      body && typeof body === "object" && "error" in body
        ? String(body.error)
        : "";
    throw new ApiError(message || "操作に失敗しました", response.status);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export const libraryApi = {
  list: (signal?: AbortSignal) =>
    api<SnippetSummary[]>("/snippets", { signal }),
  detail: (id: string, signal?: AbortSignal) =>
    api<SnippetDetail>("/snippets/" + id, { signal }),
  save: (draft: Snippet) =>
    api<SnippetDetail>("/snippets" + (draft.id ? "/" + draft.id : ""), {
      method: draft.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    }),
  remove: (s: Snippet) =>
    api<void>(`/snippets/${s.id}?revision=${s.revision}`, { method: "DELETE" }),
  query: (params: URLSearchParams, signal: AbortSignal) =>
    api<string[]>("/snippets/query?" + params, { signal }),
  guide: (id: string) =>
    api<{ markdown: string }>("/snippets/" + id + "/guide"),
};
