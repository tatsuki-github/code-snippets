import { readdir, readFile, stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { projectRoot } from "./store";

export type RecipePart = {
  id: string;
  revision: number;
  placements: string[];
  adaptations: string[];
};
export type Recipe = {
  name: string;
  title: string;
  summary: string;
  parts: RecipePart[];
  glue: string[];
  tests: string[];
};
export type UsageStat = {
  projects: number;
  examples: string[];
  adaptations: string[];
};

const SKIP = new Set([
  "node_modules",
  "dist",
  ".git",
  "samples",
  "seed",
  "uploads",
]);
async function walk(dir: string, base = "", depth = 0): Promise<string[]> {
  if (depth > 4) return [];
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const out: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory())
      out.push(...(await walk(join(dir, entry.name), rel, depth + 1)));
    else out.push(rel);
  }
  return out;
}

function readme(text: string) {
  const lines = text.split(/\r?\n/);
  const title =
    lines
      .find((l) => l.startsWith("# "))
      ?.slice(2)
      .trim() ?? "";
  const start = lines.findIndex((l) => l.startsWith("# "));
  const summary =
    lines
      .slice(start + 1)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith("```") && !l.startsWith("#")) ?? "";
  return {
    title,
    summary: summary.replace(/\s*\[[^\]]*\]\([^)]*\)/g, "").slice(0, 300),
  };
}

/** examples/ 配下の案件から、部品の組み合わせ（レシピ）と採用実績を集める。出力は決定的（名前順）。 */
export async function scanExamples(root = join(projectRoot, "examples")) {
  const names = (await readdir(root, { withFileTypes: true }).catch(() => []))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  const recipes: Recipe[] = [];
  for (const name of names) {
    const usage = (await readFile(
      join(root, name, "snippet-usage.json"),
      "utf8",
    ).then(JSON.parse, () => null)) as {
      snippets?: {
        id: string;
        revision: number;
        placements?: string[];
        adaptations?: string[];
      }[];
    } | null;
    if (!usage?.snippets?.length) continue;
    const parts = new Map<string, RecipePart>();
    for (const entry of usage.snippets) {
      const part = parts.get(entry.id) ?? {
        id: entry.id,
        revision: entry.revision,
        placements: [],
        adaptations: [],
      };
      part.revision = Math.max(part.revision, entry.revision);
      for (const p of entry.placements ?? [])
        if (!part.placements.includes(p)) part.placements.push(p);
      for (const a of entry.adaptations ?? [])
        if (!part.adaptations.includes(a)) part.adaptations.push(a);
      parts.set(entry.id, part);
    }
    const placed = new Set([...parts.values()].flatMap((p) => p.placements));
    const files = (
      await Promise.all(
        ["src", "test", "tests"].map((d) => walk(join(root, name, d), d)),
      )
    ).flat();
    const meta = readme(
      await readFile(join(root, name, "README.md"), "utf8").catch(() => ""),
    );
    recipes.push({
      name,
      title: meta.title || name,
      summary: meta.summary,
      parts: [...parts.values()],
      glue: files
        .filter(
          (f) =>
            !placed.has(f) &&
            !/\.(?:test|spec)\.[jt]sx?$/.test(f) &&
            !f.startsWith("test"),
        )
        .slice(0, 40),
      tests: files
        .filter(
          (f) =>
            /\.(?:test|spec)\.[jt]sx?$/.test(f) ||
            f.startsWith("test/") ||
            f.startsWith("tests/"),
        )
        .slice(0, 20),
    });
  }
  return recipes;
}

export function usageStats(recipes: Recipe[]) {
  const stats: Record<string, UsageStat> = {};
  for (const recipe of recipes) {
    for (const part of recipe.parts) {
      const stat = (stats[part.id] ??= {
        projects: 0,
        examples: [],
        adaptations: [],
      });
      stat.projects++;
      if (stat.examples.length < 5) stat.examples.push(recipe.name);
      for (const note of part.adaptations)
        if (
          stat.adaptations.length < 3 &&
          !stat.adaptations.includes(note.slice(0, 200))
        )
          stat.adaptations.push(note.slice(0, 200));
    }
  }
  return Object.fromEntries(
    Object.entries(stats).sort(([a], [b]) => a.localeCompare(b)),
  );
}

const tokens = (text: string) => [
  ...new Set(
    text
      .normalize("NFKC")
      .toLowerCase()
      .split(/[\s、。,./・「」()（）:：;；-]+/)
      .filter((t) => t.length >= 2),
  ),
];

export class RecipeCatalog {
  private cache?: { recipes: Recipe[]; stats: Record<string, UsageStat> };
  constructor(private readonly dir = join(projectRoot, "ai")) {}
  private async load() {
    this.cache ??= {
      recipes: await readFile(join(this.dir, "recipes.json"), "utf8").then(
        (t) => JSON.parse(t).recipes as Recipe[],
        () => [],
      ),
      stats: await readFile(join(this.dir, "usage-stats.json"), "utf8").then(
        (t) => JSON.parse(t).snippets as Record<string, UsageStat>,
        () => ({}),
      ),
    };
    return this.cache;
  }
  async list() {
    return (await this.load()).recipes.map(({ name, title }) => ({
      name,
      title,
    }));
  }
  async usage() {
    return (await this.load()).stats;
  }
  async search(query: string, titles: Map<string, string>, limit = 5) {
    const { recipes } = await this.load();
    const terms = tokens(query);
    const scored = recipes
      .map((recipe) => {
        const haystack = [
          recipe.name,
          recipe.title,
          recipe.summary,
          ...recipe.parts.map((p) => titles.get(p.id) ?? ""),
        ]
          .join(" ")
          .normalize("NFKC")
          .toLowerCase();
        const hits = terms.filter((t) => haystack.includes(t));
        return { recipe, hits };
      })
      .filter(
        (x) =>
          x.hits.length &&
          (!terms.length || x.hits.length >= Math.ceil(terms.length / 2)),
      );
    scored.sort(
      (a, b) =>
        b.hits.length - a.hits.length ||
        a.recipe.name.localeCompare(b.recipe.name),
    );
    return scored.slice(0, limit).map(({ recipe, hits }) => ({
      name: recipe.name,
      title: recipe.title,
      summary: recipe.summary,
      matchedTerms: hits,
      parts: recipe.parts.map((p) => ({
        id: p.id,
        title: titles.get(p.id) ?? null,
      })),
      tests: recipe.tests,
    }));
  }
  async get(
    name: string,
    titles: Map<string, string>,
    includeFiles: string[] = [],
  ) {
    if (!/^[\w.-]+$/.test(name))
      throw Object.assign(new Error("レシピ名の形式が不正です"), {
        status: 400,
      });
    const recipe = (await this.load()).recipes.find((r) => r.name === name);
    if (!recipe)
      throw Object.assign(new Error("レシピがありません"), { status: 404 });
    const base = resolve(projectRoot, "examples", name);
    const allowed = new Set([...recipe.glue, ...recipe.tests]);
    const files: { path: string; code: string }[] = [];
    let size = 0;
    for (const path of [...new Set(includeFiles)].slice(0, 12)) {
      if (!allowed.has(path))
        throw Object.assign(new Error(`取得できないファイルです: ${path}`), {
          status: 400,
        });
      const full = resolve(base, path);
      if (
        !full.startsWith(base + sep) ||
        !(await stat(full).then(
          (s) => s.isFile(),
          () => false,
        ))
      )
        throw Object.assign(new Error(`ファイルがありません: ${path}`), {
          status: 404,
        });
      const code = await readFile(full, "utf8");
      size += code.length;
      if (size > 120_000)
        throw Object.assign(
          new Error(
            "ファイルの合計が上限を超えます。includeFilesを減らしてください",
          ),
          { status: 413 },
        );
      files.push({ path, code });
    }
    return {
      ...recipe,
      parts: recipe.parts.map((p) => ({
        ...p,
        title: titles.get(p.id) ?? null,
      })),
      files,
      workflow: [
        "partsの部品を get_integration_bundle（ids に列挙）で照合し、競合・配置・制約を確認する",
        "各部品の fingerprint を get_snippet_files に渡し、placements を参考に配置する",
        "glue は部品同士を結ぶ案件側の実装。includeFiles に指定して実物を参照できる（案件固有なので、構成だけ参考にする）",
        "tests の観点（正常系・境界・失敗時）を利用先の入口から確認する",
      ],
    };
  }
}
