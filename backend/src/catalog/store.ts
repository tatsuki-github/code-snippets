import {
  mkdir,
  readdir,
  readFile,
  writeFile,
  rename,
  stat,
  unlink,
} from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { normalizeSnippet, type Snippet } from "../../../shared/snippet";
import { recordVerification } from "./verification";
import { analyzeFiles, fingerprint } from "./analyze";
const snippetId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function findRoot() {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const p = join(dir, "package.json");
    if (
      existsSync(p) &&
      JSON.parse(readFileSync(p, "utf8")).name === "code-snippets"
    )
      return dir;
    const parent = dirname(dir);
    if (parent === dir) throw Error("code-snippets root not found");
    dir = parent;
  }
}
export const projectRoot = findRoot();
export const dataDirectory = () =>
  resolve(process.env.SNIPPETS_DIR || join(projectRoot, "data/snippets"));
export class CatalogError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "CatalogError";
  }
}
/** 読み込んだ部品の、ファイルの状態（変更の検出用）と検証済みの内容。 */
interface CacheEntry {
  key: string;
  snippet: Snippet;
}
export class CatalogStore {
  private queue: Promise<unknown> = Promise.resolve();
  /**
   * 読み込み済みの部品。ファイルの更新日時（ナノ秒）・大きさ・inode が変わらない限り、JSON の解析と検証をやり直さない
   * （検索のたびに約 1000 件・15MB を読み直すと、1 回あたり数百 ms かかるため）。
   * 呼び出し側が結果を書き換えてもキャッシュが汚れないよう、返すのは複製。
   */
  private cache = new Map<string, CacheEntry>();
  constructor(readonly directory = dataDirectory()) {}
  private path(id: string) {
    if (!snippetId.test(id)) throw new CatalogError("IDの形式が不正です");
    return join(this.directory, id + ".json");
  }
  async get(id: string) {
    const file = this.path(id);
    try {
      const st = await stat(file, { bigint: true });
      const key = `${st.mtimeNs}:${st.size}:${st.ino}`;
      const cached = this.cache.get(id);
      if (cached?.key === key) return structuredClone(cached.snippet);
      const snippet = normalizeSnippet(
        JSON.parse(await readFile(file, "utf8")),
      );
      this.cache.set(id, { key, snippet });
      return structuredClone(snippet);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") {
        this.cache.delete(id);
        throw new CatalogError("スニペットがありません", 404);
      }
      throw e;
    }
  }
  async list() {
    const files = await readdir(this.directory).catch((e) => {
      if (e.code === "ENOENT") return [];
      throw e;
    });
    const ids = files
      .sort()
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5))
      .filter((id) => snippetId.test(id));
    const snippets = await Promise.all(
      ids.map(async (id) => {
        try {
          return await this.get(id);
        } catch (e) {
          // A deletion can finish between reading the directory and opening the file.
          if (e instanceof CatalogError && e.status === 404) return undefined;
          // Skip corrupt / schema-incompatible entries so one bad file cannot break search.
          const detail = e instanceof Error ? e.message : String(e);
          console.warn(`[catalog] skip invalid snippet ${id}: ${detail}`);
          return undefined;
        }
      }),
    );
    return snippets.filter((s) => s !== undefined);
  }
  private lock<T>(fn: () => Promise<T>): Promise<T> {
    const job = this.queue.then(fn, fn);
    this.queue = job.catch(() => {});
    return job;
  }
  async write(s: Snippet) {
    const target = this.path(s.id);
    await mkdir(this.directory, { recursive: true });
    const temp = target + "." + randomUUID() + ".tmp";
    try {
      await writeFile(temp, JSON.stringify(s, null, 2) + "\n");
      await rename(temp, target);
      this.cache.delete(s.id);
    } finally {
      await unlink(temp).catch(() => {});
    }
  }
  async save(input: unknown, id?: string) {
    return this.lock(async () => {
      if (!input || typeof input !== "object")
        throw new CatalogError("入力が不正です");
      const body = input as Record<string, unknown>;
      const old = id ? await this.get(id) : undefined;
      if (old && body.revision !== old.revision)
        throw new CatalogError(
          "別の画面で更新されています。再読み込みしてください",
          409,
        );
      const now = new Date().toISOString();
      const s = normalizeSnippet({
        ...old,
        ...body,
        id: old?.id || randomUUID(),
        createdAt: old?.createdAt || now,
        updatedAt: now,
        revision: (old?.revision || 0) + 1,
        verification: old?.verification,
        verificationHistory: old?.verificationHistory,
        source: old?.source ?? body.source,
        provenance: old?.provenance ?? body.provenance ?? [],
      });
      s.reuse.exports = analyzeFiles(s.files).exports;
      await this.write(s);
      return s;
    });
  }
  async recordVerification(
    id: string,
    expectedFingerprint: string,
    check: NonNullable<Snippet["verification"]>["checks"][number],
    checkedAt = new Date().toISOString(),
  ) {
    return this.lock(async () => {
      const current = await this.get(id);
      if (fingerprint(current) !== expectedFingerprint)
        throw new CatalogError("検証中にスニペットが更新されました", 409);
      const updated = {
        ...current,
        ...recordVerification(current, check, checkedAt),
      };
      await this.write(updated);
      return updated;
    });
  }
  async remove(id: string, revision: number) {
    return this.lock(async () => {
      const old = await this.get(id);
      if (old.revision !== revision)
        throw new CatalogError("別の画面で更新されています", 409);
      await unlink(this.path(id));
      this.cache.delete(id);
    });
  }
}
