import type { Snippet } from "../../../shared/snippet";

/** Staging paths preserve local imports; final application paths still need review. */
export function placementPlan(snippets: Snippet[]) {
  const files = snippets.flatMap((s) =>
    s.files.map((f) => ({
      snippetId: s.id,
      filename: f.name,
      role: f.role,
      stagingPath: `snippets/${s.id}/${f.name}`,
    })),
  );
  const groups = new Map<
    string,
    { snippetId: string; filename: string; code: string }[]
  >();
  for (const s of snippets)
    for (const f of s.files) {
      // Also detect collisions on the common case-insensitive macOS/Windows filesystems.
      const key = f.name.toLowerCase();
      const entries = groups.get(key) ?? [];
      entries.push({ snippetId: s.id, filename: f.name, code: f.code });
      groups.set(key, entries);
    }
  const collisions = [...groups.values()]
    .filter((entries) => entries.length > 1)
    .map((entries) => ({
      filename: entries[0].filename,
      identical: entries.every((e) => e.code === entries[0].code),
      sources: entries.map(({ code, ...source }) => source),
    }));
  return {
    files,
    collisions,
    instructions: [
      "まず stagingPath にスニペット単位で取得する。同じスニペット内の相対 import を維持し、同名ファイルを上書きしない。",
      "stagingPath は取得時の配置例。設定ファイル・SQL・文書の最終配置先は各導入ガイドの指定を優先する。",
      "identical は本文の一致だけを示す。共有する場合は相対 import の解決先とモジュール内の状態（キャッシュ・トランザクション等）を確認する。",
      "example / preview / test は利用例として確認し、必要な implementation だけ本番へ組み込む。",
    ],
  };
}
