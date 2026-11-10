import type { SnippetFile } from "../../../shared/snippet";

export type Conventions = {
  fileNaming?: "camelCase" | "kebab-case" | "PascalCase" | "snake_case";
  pathAlias?: string;
  testRunner?: "vitest" | "jest" | "node:test";
  importExtensions?: "none" | "js" | "ts";
};

const words = (stem: string) =>
  stem
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
const cap = (w: string) => w[0]!.toUpperCase() + w.slice(1);
export function renameStem(stem: string, naming: Conventions["fileNaming"]) {
  if (!naming || !/^[A-Za-z][\w-]*$/.test(stem)) return stem;
  const w = words(stem);
  if (!w.length) return stem;
  if (naming === "kebab-case") return w.join("-");
  if (naming === "snake_case") return w.join("_");
  if (naming === "PascalCase") return w.map(cap).join("");
  return w[0] + w.slice(1).map(cap).join("");
}

const CODE =
  /^(?<stem>[\w-]+?)(?<infix>\.(?:test|example|spec))?(?<ext>\.(?:tsx?|jsx?))$/;
/** 規約に合わせた最終ファイル名（コード以外のファイルは変えない）。 */
export function finalName(name: string, c: Conventions = {}) {
  const m = CODE.exec(name);
  if (!m?.groups || !c.fileNaming) return name;
  return (
    renameStem(m.groups.stem!, c.fileNaming) +
    (m.groups.infix ?? "") +
    m.groups.ext!
  );
}
export function importPathFor(name: string, c: Conventions = {}) {
  const m = CODE.exec(finalName(name, c));
  if (!m?.groups || !c.pathAlias) return undefined;
  const ext =
    c.importExtensions === "js"
      ? ".js"
      : c.importExtensions === "ts"
        ? m.groups.ext
        : "";
  return `${c.pathAlias.replace(/\/$/, "")}/${m.groups.stem}${m.groups.infix ?? ""}${ext}`;
}

/** 返却ファイルの名前・相対import・テストランナーを利用先の規約へ寄せる。内容の意味は変えない。 */
export function adaptFiles(files: SnippetFile[], c: Conventions) {
  const applied: string[] = [];
  const notes: string[] = [];
  const names = new Map(files.map((f) => [f.name, finalName(f.name, c)]));
  const stemMap = new Map<string, string>();
  for (const [from, to] of names) {
    const a = CODE.exec(from)?.groups,
      b = CODE.exec(to)?.groups;
    if (a && b)
      stemMap.set(a.stem! + (a.infix ?? ""), b.stem! + (b.infix ?? ""));
  }
  const ext = (spec: string, original: string) => {
    const bare = spec.replace(/\.(?:[jt]sx?)$/, "");
    if (c.importExtensions === "js") return bare + ".js";
    if (c.importExtensions === "ts")
      return bare + (/\.tsx$/.test(original) ? ".tsx" : ".ts");
    if (c.importExtensions === "none") return bare;
    return spec;
  };
  if (c.testRunner === "node:test")
    notes.push(
      "node:test への自動変換は未対応です。テストは vitest の記法のまま返します。",
    );
  const out = files.map((f) => {
    let code = f.code;
    if (/\.(?:tsx?|jsx?)$/.test(f.name)) {
      code = code.replace(
        /(\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*)(["'])(\.\/[^"']+)\2/g,
        (whole, head: string, q: string, spec: string) => {
          const bare = spec.slice(2).replace(/\.(?:[jt]sx?)$/, "");
          const mapped = stemMap.get(bare);
          const next = "./" + ext(mapped ?? spec.slice(2), spec);
          return next === spec ? whole : `${head}${q}${next}${q}`;
        },
      );
      if (f.role === "test" && c.testRunner === "jest") {
        code = code.replace(
          /^import\s*\{[^}]*\}\s*from\s*["']vitest["'];?\n/m,
          "",
        );
        code = code.replace(/\bvi\./g, "jest.");
      }
    }
    return {
      ...f,
      name: names.get(f.name) ?? f.name,
      ...(names.get(f.name) !== f.name ? { originalName: f.name } : {}),
      code,
    };
  });
  if (out.some((f) => "originalName" in f))
    applied.push(`ファイル名を ${c.fileNaming} に変更し、相対 import を追従`);
  if (c.importExtensions && c.importExtensions !== "none")
    applied.push(
      `相対 import の拡張子を .${c.importExtensions === "js" ? "js" : "ts"} に統一`,
    );
  if (c.importExtensions === "none") applied.push("相対 import の拡張子を除去");
  if (c.testRunner === "jest" && files.some((f) => f.role === "test"))
    applied.push(
      "テストを jest のグローバル API へ変換（vitest の import を除去、vi を jest に置換）",
    );
  return { files: out, applied, notes };
}
