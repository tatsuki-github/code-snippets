"use client";

/**
 * ツール利用を監査用 API に POST する。
 * {@link SaveButton} の `fetch("/api/records", …)` と同じ形（相対 URL・ヘッダ・JSON body のみ）。
 */
export function logToolUsage(tool: string, inputs: Record<string, unknown>): void {
  if (typeof window === "undefined") {
    return;
  }

  void fetch("/api/tool-usage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool, inputs }),
  })
    .then(async (res) => {
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        console.error("[audit-client] Audit request failed:", res.status, text);
      }
    })
    .catch((err: unknown) => {
      console.error("[audit-client] Failed to log tool usage:", err);
    });
}
