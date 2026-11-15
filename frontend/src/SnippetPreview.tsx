import { useEffect, useState } from "react";
type FileItem = { name: string; language: string; code: string };
export function SnippetPreview({ files }: { files: FileItem[] }) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; html: string }
  >({ status: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    void fetch("/api/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files }),
      signal: controller.signal,
    })
      .then(async (r) => {
        const value = await r.json().catch(() => ({}));
        if (!r.ok || typeof value.html !== "string")
          throw Error(value.error || "プレビューの生成に失敗しました");
        if (!controller.signal.aborted)
          setState({ status: "ready", html: value.html });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setState({ status: "error", message: String(e.message || e) });
      });
    return () => controller.abort();
  }, [files]);
  if (state.status === "loading")
    return (
      <div className="preview-message" role="status">
        プレビューを準備しています…
      </div>
    );
  if (state.status === "error")
    return (
      <div className="preview-message" role="status">
        <strong>プレビューを表示できません</strong>
        <p>{state.message}</p>
        <p>
          独自の使用例は、default exportを持つ Preview.tsx
          を同じスニペットに追加してください。
        </p>
      </div>
    );
  return (
    <iframe
      title="スニペットのプレビュー"
      sandbox="allow-scripts"
      srcDoc={state.html}
      className="snippet-preview"
    />
  );
}
