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

const ENV_FILE_NAMES = new Set([
  ".env",
  ".env.local",
  ".env.development",
  ".env.development.local",
  ".env.production",
  ".env.production.local",
  ".env.staging",
]);

export type WalkedEnvFile = {
  absolutePath: string;
  relativePath: string;
};

async function walkEnvDir(
  root: string,
  dir: string,
  out: WalkedEnvFile[],
  maxFiles: number,
): Promise<void> {
  if (out.length >= maxFiles) return;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    if (out.length >= maxFiles) return;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      await walkEnvDir(root, full, out, maxFiles);
    } else if (ent.isFile() && ENV_FILE_NAMES.has(ent.name)) {
      out.push({
        absolutePath: full,
        relativePath: path.relative(root, full).split(path.sep).join("/"),
      });
    }
  }
}

export async function walkEnvFiles(root: string, maxFiles = 32): Promise<WalkedEnvFile[]> {
  const out: WalkedEnvFile[] = [];
  await walkEnvDir(root, root, out, maxFiles);
  return out;
}
