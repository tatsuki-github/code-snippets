import fs from "node:fs/promises";
import path from "node:path";

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".git",
  ".next",
  "coverage",
  ".turbo",
  "out",
]);

const SOURCE_EXT = new Set([
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
]);

export type WalkOptions = {
  maxFiles: number;
  maxFileBytes: number;
};

export type WalkedFile = {
  absolutePath: string;
  relativePath: string;
  size: number;
};

async function walkDir(
  root: string,
  dir: string,
  options: WalkOptions,
  out: WalkedFile[],
): Promise<void> {
  if (out.length >= options.maxFiles) return;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    if (out.length >= options.maxFiles) return;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      await walkDir(root, full, options, out);
    } else if (ent.isFile()) {
      const ext = path.extname(ent.name).toLowerCase();
      if (!SOURCE_EXT.has(ext)) continue;
      const st = await fs.stat(full);
      if (st.size > options.maxFileBytes) continue;
      out.push({
        absolutePath: full,
        relativePath: path.relative(root, full).split(path.sep).join("/"),
        size: st.size,
      });
    }
  }
}

export async function walkSourceFiles(
  root: string,
  options: WalkOptions,
): Promise<WalkedFile[]> {
  const out: WalkedFile[] = [];
  await walkDir(root, root, options, out);
  return out;
}
