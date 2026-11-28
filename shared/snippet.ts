import { z } from "zod";
import semver from "semver";
/** Implementation/example file names. Preview remains limited to TS/JSX/CSS/JSON in preview.ts. */
export const SNIPPET_FILE_EXT =
  "(?:tsx?|jsx?|css|json|py|sh|ps1|sql|go|ya?ml|toml|md|rs|java|kt|rb|php|cs|swift|c|cpp|h|hpp|html|scss|tf|hcl|bicep|prisma|conf|service|timer)";
export const snippetFileNameRe = new RegExp(
  `^(?:[\\w.-]+\\.${SNIPPET_FILE_EXT}|Dockerfile(?:\\.[\\w-]+)?)$`,
);
export const fileSchema = z.object({
  name: z.string().regex(snippetFileNameRe),
  language: z.string(),
  code: z.string(),
  role: z
    .enum(["implementation", "example", "preview", "test"])
    .default("implementation"),
});
export const dependencySchema = z.object({
  name: z.string().min(1),
  range: z
    .string()
    .refine((v) => semver.validRange(v) !== null, "バージョン範囲が不正です")
    .nullable(),
  kind: z.enum(["runtime", "peer", "style", "builtin"]),
  notes: z.string(),
});
const lines = z
  .array(z.string())
  .transform((xs) => xs.map((x) => x.trim()).filter(Boolean));
export const reuseSchema = z.object({
  status: z.enum(["draft", "ready"]).default("draft"),
  purpose: z.string().trim(),
  useCases: lines,
  notFor: lines,
  aliases: lines,
  runtime: z.enum(["browser", "node", "universal", "unknown"]),
  ssr: z.enum(["compatible", "client-only", "unknown"]),
  dependencies: z.array(dependencySchema),
  requirements: lines,
  exports: z.array(
    z.object({ file: z.string(), name: z.string(), declaration: z.string() }),
  ),
  exampleFiles: lines,
  steps: lines,
  adaptations: lines,
  invariants: lines,
  limitations: lines,
  checks: lines,
});
export const verificationSchema = z.object({
  fingerprint: z.string(),
  checkedAt: z.string(),
  checks: z.array(
    z.object({
      kind: z.enum(["typecheck", "unit", "render", "integration", "browser"]),
      environment: z.string(),
      command: z.string(),
      checkedAt: z.string().optional(),
    }),
  ),
});
export const snippetSchema = z
  .object({
    schemaVersion: z.literal(2),
    id: z.string().uuid(),
    title: z.string().trim().min(1),
    description: z.string(),
    technologies: z.array(z.string()),
    category: z.string(),
    tags: z.array(z.string()),
    files: z.array(fileSchema).min(1),
    favorite: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
    revision: z.number().int().positive(),
    reuse: reuseSchema,
    source: z.record(z.string(), z.unknown()).optional(),
    provenance: z
      .array(
        z.object({
          file: z.string(),
          path: z.string().nullable(),
          commit: z.string().nullable(),
          note: z.string(),
        }),
      )
      .default([]),
    verification: verificationSchema.optional(),
    verificationHistory: z.array(verificationSchema).optional(),
  })
  .superRefine((s, ctx) => {
    if (new Set(s.files.map((f) => f.name)).size !== s.files.length)
      ctx.addIssue({ code: "custom", message: "ファイル名が重複しています" });
    for (const f of s.reuse.exampleFiles)
      if (
        !s.files.some(
          (x) => x.name === f && ["example", "preview"].includes(x.role),
        )
      )
        ctx.addIssue({
          code: "custom",
          message: `使用例ファイルがありません: ${f}`,
        });
    if (
      s.reuse.status === "ready" &&
      (!s.reuse.purpose ||
        !s.reuse.useCases.length ||
        !s.reuse.steps.length ||
        !s.reuse.exampleFiles.length ||
        !s.reuse.checks.length ||
        s.reuse.runtime === "unknown")
    )
      ctx.addIssue({
        code: "custom",
        message:
          "利用可能にするには用途・環境・使用例・手順・確認項目が必要です",
      });
  });
export type Snippet = z.infer<typeof snippetSchema>;
export type Reuse = z.infer<typeof reuseSchema>;
export type SnippetFile = z.infer<typeof fileSchema>;
export const defaultReuse = (purpose = ""): Reuse => ({
  status: "draft",
  purpose,
  useCases: [],
  notFor: [],
  aliases: [],
  runtime: "unknown",
  ssr: "unknown",
  dependencies: [],
  requirements: [],
  exports: [],
  exampleFiles: [],
  steps: [],
  adaptations: [],
  invariants: [],
  limitations: [],
  checks: [],
});
export function normalizeSnippet(input: unknown): Snippet {
  const s = z
    .object({ schemaVersion: z.union([z.literal(1), z.literal(2)]).optional() })
    .passthrough()
    .parse(input);
  return snippetSchema.parse({
    ...s,
    schemaVersion: 2,
    reuse:
      s.reuse ??
      defaultReuse(typeof s.description === "string" ? s.description : ""),
    files: Array.isArray(s.files)
      ? s.files.map((f) =>
          f && typeof f === "object"
            ? {
                ...f,
                role:
                  f.role ??
                  (/^Preview\.[jt]sx$/.test(f.name)
                    ? "preview"
                    : "implementation"),
              }
            : f,
        )
      : s.files,
  });
}

/** Lightweight management list item; code and integration details are fetched on selection. */
export type SnippetSummary = Pick<
  Snippet,
  | "id"
  | "title"
  | "description"
  | "technologies"
  | "category"
  | "tags"
  | "favorite"
  | "updatedAt"
  | "revision"
>;
export type SnippetDetail = Snippet & {
  verificationStatus: "unverified" | "current" | "stale";
};
export function snippetSummary(s: Snippet): SnippetSummary {
  const {
    id,
    title,
    description,
    technologies,
    category,
    tags,
    favorite,
    updatedAt,
    revision,
  } = s;
  return {
    id,
    title,
    description,
    technologies,
    category,
    tags,
    favorite,
    updatedAt,
    revision,
  };
}
