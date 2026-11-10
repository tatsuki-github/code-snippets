import type { Snippet } from "../../../shared/snippet";

export const RUNTIMES = ["browser", "node", "workers", "deno", "bun"] as const;
export type RuntimeName = (typeof RUNTIMES)[number];
export type SupportState =
  "supported" | "needs-compat" | "unsupported" | "unknown";
export type RuntimeSupport = Record<
  RuntimeName,
  { state: SupportState; note?: string }
>;

const NODE_ONLY_MODULES = new Set([
  "fs",
  "child_process",
  "sqlite",
  "net",
  "http",
  "http2",
  "https",
  "cluster",
  "worker_threads",
  "readline",
  "vm",
  "os",
  "dns",
  "tls",
  "dgram",
]);
const NODE_GLOBALS =
  /\b(?:process\.(?:env|cwd|argv|exit|platform|versions|memoryUsage|hrtime)|Buffer\b|__dirname|__filename|require\()/;
const DOM_GLOBALS =
  /\b(?:document\.|window\.|localStorage|sessionStorage|navigator\.|HTMLElement|addEventListener)/;

/** コードの静的な走査による推定。実行環境での動作確認の代わりにはならない。 */
export function runtimeSupport(snippet: Snippet): RuntimeSupport {
  const files = snippet.files.filter((f) => f.role === "implementation");
  const unknown = (note: string): RuntimeSupport => ({
    browser: { state: "unknown", note },
    node: { state: "unknown", note },
    workers: { state: "unknown", note },
    deno: { state: "unknown", note },
    bun: { state: "unknown", note },
  });
  if (
    !files.length ||
    files.some((f) => !/\.(?:tsx?|jsx?|mjs|cjs)$/.test(f.name))
  )
    return unknown("TypeScript / JavaScript 以外は判定しません");
  const code = files.map((f) => f.code).join("\n");
  const nodeModules = new Set<string>();
  for (const m of code.matchAll(
    /(?:from\s+|import\s*\(\s*|require\s*\(\s*)["']node:([\w/]+)["']/g,
  ))
    nodeModules.add(m[1]!.split("/")[0]!);
  const nodeOnly = [...nodeModules].filter((name) =>
    NODE_ONLY_MODULES.has(name),
  );
  const usesNode =
    nodeModules.size > 0 ||
    NODE_GLOBALS.test(code) ||
    snippet.reuse.runtime === "node";
  const usesDom =
    DOM_GLOBALS.test(code) ||
    snippet.reuse.runtime === "browser" ||
    snippet.reuse.ssr === "client-only";
  const result = {} as RuntimeSupport;
  result.browser = usesNode
    ? {
        state: "unsupported",
        note: `Node.js の API（${[...nodeModules].map((m) => "node:" + m).join(", ") || "process / Buffer など"}）を使用`,
      }
    : { state: "supported" };
  result.node = usesDom
    ? { state: "unsupported", note: "DOM・ブラウザのグローバルを使用" }
    : { state: "supported" };
  result.workers = usesDom
    ? { state: "unsupported", note: "DOM・ブラウザのグローバルを使用" }
    : nodeOnly.length
      ? {
          state: "unsupported",
          note: `${nodeOnly.map((m) => "node:" + m).join(", ")} は Workers で使えません`,
        }
      : usesNode
        ? {
            state: "needs-compat",
            note:
              "wrangler.toml の compatibility_flags に nodejs_compat が必要。使用箇所: " +
              ([...nodeModules].map((m) => "node:" + m).join(", ") ||
                "process / Buffer など"),
          }
        : { state: "supported" };
  result.deno = usesDom
    ? { state: "unsupported", note: "DOM・ブラウザのグローバルを使用" }
    : usesNode
      ? {
          state: "needs-compat",
          note: "node: プレフィックスの互換層を使う。process / Buffer はimportが必要",
        }
      : { state: "supported" };
  result.bun = usesDom
    ? { state: "unsupported", note: "DOM・ブラウザのグローバルを使用" }
    : nodeModules.has("sqlite")
      ? {
          state: "needs-compat",
          note: "node:sqlite は bun:sqlite への置き換えが必要",
        }
      : { state: "supported" };
  return result;
}

export function runtimeAllows(snippet: Snippet, runtime: RuntimeName) {
  if (runtime === "browser" || runtime === "node")
    return (
      snippet.reuse.runtime === "universal" || snippet.reuse.runtime === runtime
    );
  return runtimeSupport(snippet)[runtime].state !== "unsupported";
}
