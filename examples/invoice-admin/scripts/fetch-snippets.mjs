// Restore the generated library through the public MCP API, including snapshot validation.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
const project = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(project, "../..");
const NEEDS = [
  ["認証 API（登録・ログイン", "src/lib"],
  ["CRUD API 一式", "src/lib"],
  ["API ミドルウェア集", "src/lib"],
  ["Node.js で fetch ハンドラー", "src/lib"],
  ["CSV の読み書き", "src/lib"],
  ["静的ファイル配信", "src/lib"],
  ["消費税・インボイス計算", "src/lib"],
  ["日本の祝日判定", "src/lib"],
  ["環境変数の検証と型付き設定", "src/lib"],
  ["API テストキット", "src/lib"],
  ["ユーザー・ロール・権限・セッションのスキーマ", "db"],
  ["請求・サブスクリプションのスキーマ", "db"],
  ["データテーブル（並び替え", "web/src/lib"],
  ["認証状態の Context", "web/src/lib"],
  ["管理画面レイアウト", "web/src/lib"],
  ["useForm（フォーム", "web/src/lib"],
  ["useQuery / useMutation", "web/src/lib"],
];
const client = new Client({ name: "invoice-admin-setup", version: "2.0.0" });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [join(repo, "dist-mcp/index.mjs")],
  cwd: repo,
});
const call = async (name, args) => {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw new Error(JSON.stringify(result.content));
  return (
    result.structuredContent?.result ??
    JSON.parse(result.content.find((c) => c.type === "text").text)
  );
};
try {
  await client.connect(transport);
  const found = [];
  for (const [query, destination] of NEEDS) {
    const hits = await call("search_snippets", {
      query,
      readiness: "ready",
      language: destination === "db" ? "sql" : "typescript",
      limit: 20,
    });
    const hit = hits.find((item) => item.title.startsWith(query));
    if (!hit) throw new Error(`Exact catalog entry missing: ${query}`);
    found.push({ ...hit, destination });
  }
  const manifests = new Map();
  for (const browser of [false, true]) {
    const entries = found.filter(
      (item) => (item.destination === "web/src/lib") === browser,
    );
    for (let offset = 0; offset < entries.length; offset += 10) {
      const target = browser
        ? {
            runtime: "browser",
            framework: "vite",
            packages: {
              react: "18.3.1",
              "react-dom": "18.3.1",
              tailwindcss: "3.4.19",
            },
          }
        : { runtime: "node", framework: "express" };
      const bundle = await call("get_integration_bundle", {
        ids: entries.slice(offset, offset + 10).map((item) => item.id),
        target,
        format: "compact",
      });
      if (bundle.conflicts.length)
        throw new Error(JSON.stringify(bundle.conflicts));
      for (const item of bundle.compatibility) {
        const blockers = item.issues.filter(
          (issue) => !issue.includes("バージョン互換性は未確認"),
        );
        if (blockers.length)
          throw new Error(JSON.stringify({ ...item, issues: blockers }));
        if (item.issues.length)
          console.warn(
            `Consumer typecheck/tests/build must verify unknown dependency support: ${JSON.stringify(item)}`,
          );
      }
      for (const item of bundle.manifest) manifests.set(item.id, item);
    }
  }
  const usage = [];
  for (const item of found) {
    const manifest = manifests.get(item.id);
    const snapshot = await call("get_snippet_files", {
      id: item.id,
      fingerprint: manifest.fingerprint,
    });
    for (const file of snapshot.files.filter(
      (file) => file.role === "implementation",
    )) {
      const directory = join(
        project,
        file.name.endsWith(".sql") ? "db" : item.destination,
      );
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, file.name), file.code);
      usage.push({
        id: item.id,
        revision: snapshot.revision,
        fingerprint: snapshot.fingerprint,
        placements: [
          relative(project, join(directory, file.name)).split("\\").join("/"),
        ],
      });
    }
    console.log(`Restored: ${item.title}`);
  }
  writeFileSync(
    join(project, "snippet-usage.json"),
    JSON.stringify({ schemaVersion: 1, snippets: usage }, null, 2) + "\n",
  );
} finally {
  await client.close();
  await transport.close();
}
