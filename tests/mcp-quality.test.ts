import { describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CatalogService, freshness } from "../backend/src/catalog/service";
import { CatalogStore } from "../backend/src/catalog/store";
import { adaptFiles, finalName } from "../backend/src/catalog/conventions";
import { runtimeSupport } from "../backend/src/catalog/runtimeSupport";
import { normalizeSnippet, defaultReuse } from "../shared/snippet";

const service = new CatalogService(new CatalogStore(), undefined, undefined);
const find = async (query: string, options = {}) =>
  (await service.search(query, { readiness: "ready", ...options }))[0]!;

describe("検証済み・テスト同梱の絞り込みと並び順", () => {
  it("hasTests は同梱テストを持つ部品だけを返し、テスト名を取得できる", async () => {
    const results = await service.search("", { hasTests: true, limit: 20 });
    expect(results.length).toBeGreaterThanOrEqual(10);
    expect(results.every((r) => r.hasTests)).toBe(true);
    const money = await find("money 金額計算", { hasTests: true });
    const detail = await service.detail(money.id);
    expect(detail.files.some((f) => f.role === "test")).toBe(true);
  });

  it("verifiedOnly は現在のコードに検証記録がある部品だけを返す", async () => {
    const results = await service.search("署名", {
      verifiedOnly: true,
      limit: 20,
    });
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.every(
        (r) => r.verification === "current" && r.freshness.kinds.length > 0,
      ),
    ).toBe(true);
  });

  it("同じ一致度なら、テスト同梱の部品が先に出る", async () => {
    const results = await service.search("jwt", { limit: 20 });
    const first = results.findIndex((r) => r.hasTests);
    const firstWithout = results.findIndex(
      (r) =>
        !r.hasTests && r.match.matchedTerms === results[0]!.match.matchedTerms,
    );
    if (first !== -1 && firstWithout !== -1)
      expect(first).toBeLessThan(firstWithout);
    expect(results.some((r) => r.hasTests)).toBe(true);
  });
});

describe("同梱テストの取得と利用先の規約への変換", () => {
  it("テストを実装と同じ階層の名前で取得できる", async () => {
    const jwt = await find("jwt", { hasTests: true });
    const { fingerprint } = await service.detail(jwt.id);
    const files = await service.files(jwt.id, fingerprint, [
      "jwt.ts",
      "jwt.test.ts",
    ]);
    const test = files.files.find((f) => f.name === "jwt.test.ts")!;
    expect(test.role).toBe("test");
    expect(test.code).toContain("from './jwt'");
  });

  it("ファイル名・相対import・テストランナーを規約に合わせる", () => {
    const files = [
      {
        name: "passwordHash.ts",
        language: "typescript",
        role: "implementation" as const,
        code: "import { x } from './passwordPolicy';\nexport const y = 1;\n",
      },
      {
        name: "passwordPolicy.ts",
        language: "typescript",
        role: "implementation" as const,
        code: "export const x = 1;\n",
      },
      {
        name: "passwordHash.test.ts",
        language: "typescript",
        role: "test" as const,
        code: "import { describe, expect, it, vi } from 'vitest';\nimport { y } from './passwordHash';\ndescribe('a', () => it('b', () => { vi.fn(); expect(y).toBe(1); }));\n",
      },
    ];
    const out = adaptFiles(files, {
      fileNaming: "kebab-case",
      importExtensions: "js",
      testRunner: "jest",
    });
    expect(out.files.map((f) => f.name)).toEqual([
      "password-hash.ts",
      "password-policy.ts",
      "password-hash.test.ts",
    ]);
    expect(out.files[0]!.code).toContain("from './password-policy.js'");
    expect(out.files[2]!.code).toContain("from './password-hash.js'");
    expect(out.files[2]!.code).not.toContain("vitest");
    expect(out.files[2]!.code).toContain("jest.fn()");
    expect(out.files[0]).toMatchObject({ originalName: "passwordHash.ts" });
    expect(finalName("README.md", { fileNaming: "kebab-case" })).toBe(
      "README.md",
    );
    expect(adaptFiles(files, { testRunner: "node:test" }).notes[0]).toContain(
      "未対応",
    );
  });

  it("get_snippet_files に conventions を渡すと変換結果と適用内容を返す", async () => {
    const jwt = await find("jwt", { hasTests: true });
    const { fingerprint } = await service.detail(jwt.id);
    const result = await service.files(jwt.id, fingerprint, ["jwt.test.ts"], {
      testRunner: "jest",
      pathAlias: "@/lib",
    });
    expect(result).toMatchObject({
      adaptation: { applied: [expect.stringContaining("jest")] },
    });
    const bundle = await service.bundle(
      [jwt.id],
      { conventions: { fileNaming: "kebab-case", pathAlias: "@/lib" } },
      "compact",
    );
    expect(
      bundle.placement.files.find((f) => f.role === "implementation"),
    ).toMatchObject({ importPath: "@/lib/jwt" });
  });
});

describe("Workers / Deno / Bun への適合", () => {
  const make = (code: string, runtime: "universal" | "node" = "universal") =>
    normalizeSnippet({
      id: "550e8400-e29b-41d4-a716-446655440000",
      title: "t",
      description: "",
      technologies: [],
      category: "Utilities",
      tags: [],
      favorite: false,
      createdAt: "",
      updatedAt: "",
      revision: 1,
      files: [{ name: "a.ts", language: "typescript", code }],
      reuse: { ...defaultReuse("p"), runtime },
    });

  it("Web標準のみなら全環境で使える", () => {
    const s = runtimeSupport(
      make(
        'export const f = (x: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(x));',
      ),
    );
    expect(Object.values(s).every((v) => v.state === "supported")).toBe(true);
  });

  it("node:fs はWorkersで使えず、node:cryptoは互換フラグが必要と示す", () => {
    const fsCode = runtimeSupport(
      make(
        "import { readFileSync } from 'node:fs';\nexport const f = readFileSync;",
        "node",
      ),
    );
    expect(fsCode.workers.state).toBe("unsupported");
    expect(fsCode.browser.state).toBe("unsupported");
    const crypto = runtimeSupport(
      make(
        "import { createHash } from 'node:crypto';\nexport const f = createHash;",
        "node",
      ),
    );
    expect(crypto.workers).toMatchObject({
      state: "needs-compat",
      note: expect.stringContaining("nodejs_compat"),
    });
    expect(crypto.bun.state).toBe("supported");
  });

  it("target.runtime=workers の照合と検索の絞り込みに反映される", async () => {
    const sqlite = (
      await service.search("sqlite", { readiness: "ready", limit: 20 })
    ).find((r) => /sqlite/i.test(r.title) && r.runtime === "node");
    expect(sqlite).toBeTruthy();
    const onWorkers = await service.search("sqlite", {
      readiness: "ready",
      runtime: "workers",
      limit: 20,
    });
    expect(onWorkers.some((r) => r.id === sqlite!.id)).toBe(false);
    const checked = await service.search("jwt", {
      readiness: "ready",
      target: { runtime: "workers" },
      limit: 5,
    });
    expect(checked.every((r) => Array.isArray(r.compatibility.issues))).toBe(
      true,
    );
  });
});

describe("鮮度", () => {
  it("検証から180日を超えると outdated になる", async () => {
    const [first] = await service.search("jwt", { verifiedOnly: true });
    const snippet = await service.store.get(first!.id);
    expect(freshness(snippet).outdated).toBe(false);
    const later = freshness(snippet, Date.now() + 200 * 86_400_000);
    expect(later).toMatchObject({
      outdated: true,
      note: expect.stringContaining("日経過"),
    });
  });
});

describe("案件の構成例（レシピ）と採用実績", () => {
  it("依頼文から構成例を探し、部品・配置・テストを返す", async () => {
    const found = await service.searchRecipes("Docker 隔離ジョブ");
    expect(found.length).toBeGreaterThan(0);
    const recipe = await service.recipe(found[0]!.name);
    expect(recipe.parts.length).toBeGreaterThan(0);
    expect(recipe.parts[0]).toMatchObject({
      id: expect.any(String),
      placements: expect.any(Array),
    });
    expect(recipe.parts.some((p) => p.title)).toBe(true);
    expect(recipe.workflow.length).toBeGreaterThan(0);
  });

  it("結線ファイルの実物を取得できるが、一覧にないパスは拒否する", async () => {
    const recipe = await service.recipe("a2a-agent-card-skill-endpoint");
    expect(recipe.glue).toContain("src/cli.ts");
    const withFiles = await service.recipe("a2a-agent-card-skill-endpoint", [
      "src/cli.ts",
    ]);
    expect(withFiles.files[0]!.code.length).toBeGreaterThan(10);
    await expect(
      service.recipe("a2a-agent-card-skill-endpoint", ["package.json"]),
    ).rejects.toThrow("取得できない");
    await expect(
      service.recipe("a2a-agent-card-skill-endpoint", ["../../package.json"]),
    ).rejects.toThrow();
    await expect(service.recipe("../etc")).rejects.toThrow("形式");
    await expect(service.recipe("not-found")).rejects.toThrow("ありません");
  });

  it("採用実績が検索結果と詳細に付く", async () => {
    const [hit] = await service.search("A2A Agent Card スキル 接続先", {
      readiness: "ready",
    });
    const detail = await service.detail(hit!.id);
    expect(detail.usage?.projects ?? 0).toBeGreaterThan(0);
  });
});

describe("未ヒットの記録", () => {
  it("既定では何も書かず、指定したときだけ見つからなかった依頼文を追記する", async () => {
    const dir = await mkdtemp(join(tmpdir(), "misses-"));
    try {
      const file = join(dir, "miss.jsonl");
      await new CatalogService(new CatalogStore(), undefined, undefined).search(
        "zzqqxxyy",
      );
      const logging = new CatalogService(new CatalogStore(), undefined, file);
      await logging.search("zzqqxxyy", { readiness: "ready" });
      await logging.search("jwt");
      const rows = (await readFile(file, "utf8"))
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        query: "zzqqxxyy",
        mode: "none",
        results: 0,
        filters: { readiness: "ready" },
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
