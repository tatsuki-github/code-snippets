import { expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CatalogStore } from "../backend/src/catalog/store";
import { fingerprint, verificationState } from "../backend/src/catalog/analyze";
it("preserves same-version evidence, archives stale checks, and rejects changed verification inputs", async () => {
  const directory = await mkdtemp(join(tmpdir(), "evidence-"));
  try {
    const store = new CatalogStore(directory);
    const original = await store.save({
      title: "fixture",
      description: "",
      technologies: [],
      category: "Utilities",
      tags: [],
      files: [
        { name: "test.ts", language: "typescript", code: "export const n=1" },
      ],
      favorite: false,
    });
    const check = (kind: "integration" | "typecheck") => ({
      kind,
      environment: "fixture",
      command: "test",
    });
    await store.recordVerification(
      original.id,
      fingerprint(original),
      check("integration"),
      "2026-01-01",
    );
    const verified = await store.recordVerification(
      original.id,
      fingerprint(original),
      check("typecheck"),
      "2026-01-02",
    );
    expect(verified.verification?.checks.map((c) => c.kind)).toEqual([
      "integration",
      "typecheck",
    ]);
    expect(verified.verification?.checks[0].checkedAt).toBe("2026-01-01");
    const changed = await store.save(
      {
        ...verified,
        files: [{ ...verified.files[0], code: "export const n=2" }],
      },
      original.id,
    );
    expect(verificationState(changed)).toBe("stale");
    await expect(
      store.recordVerification(
        changed.id,
        fingerprint(original),
        check("typecheck"),
      ),
    ).rejects.toMatchObject({ status: 409 });
    const rechecked = await store.recordVerification(
      changed.id,
      fingerprint(changed),
      check("typecheck"),
      "2026-01-03",
    );
    expect(rechecked.verification?.checks.map((c) => c.kind)).toEqual([
      "typecheck",
    ]);
    expect(rechecked.verificationHistory).toEqual([verified.verification]);
    expect(verificationState(rechecked)).toBe("current");
    const edited = await store.save(
      { ...rechecked, title: "renamed", verificationHistory: [] },
      rechecked.id,
    );
    expect(edited.verificationHistory).toEqual(rechecked.verificationHistory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
