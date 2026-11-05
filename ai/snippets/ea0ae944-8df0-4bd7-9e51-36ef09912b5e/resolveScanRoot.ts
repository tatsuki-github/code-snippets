import fs from "node:fs/promises";
import path from "node:path";

/**
 * SCAN_ROOT: process.cwd() からの相対、または絶対パス。
 *
 * cwd は通常 backend/。このとき `../foo` は「モノレポ直下の foo」。
 * 多くの「兄弟リポ」は m-komori/foo の並びなので `../../foo` を指す。
 *
 * 開発時（NODE_ENV が production 以外）:
 * - 未設定 → モノレポルート（path.join("..")）を試す
 * - `../単一セグメント` が無い → `../../同一セグメント` を試す
 * - それでも無い → モノレポルートを試す
 */
export type ScanRootResolution = {
  root: string | null;
  /** .env の値（未設定なら null） */
  envRaw: string | null;
  /** 試した絶対パス（順） */
  triedPaths: string[];
  /** SCAN_ROOT 未設定で開発時にモノレポルートを使った */
  devDefaultDotDot: boolean;
  /** SCAN_ROOT を指定したが無効で、開発時にモノレポルートへ落とした */
  devFallbackToMonorepoRoot: boolean;
  /** `../名前` が無く、`../../名前`（リポジトリの外の兄弟）で解決した */
  devGrandparentSiblingGuess: boolean;
};

async function isDirectory(abs: string): Promise<boolean> {
  try {
    const st = await fs.stat(abs);
    return st.isDirectory();
  } catch {
    return false;
  }
}

/**
 * `../repo-name` のように「親の直下の1セグメント」のときだけ、
 * `../../repo-name`（モノレポの親＝多くの場合 作業者がいるリポジトリ直下の兄弟）を追加候補にする。
 */
function grandparentSiblingCandidate(envRaw: string): string | null {
  const normalized = path.normalize(envRaw).replace(/\\/g, "/");
  const m = /^\.\.\/([^/]+)\/?$/.exec(normalized);
  if (!m?.[1]) return null;
  const name = m[1];
  if (name === "." || name === "..") return null;
  return path.join("..", "..", name);
}

export async function resolveScanRootState(): Promise<ScanRootResolution> {
  const envRaw = process.env.SCAN_ROOT?.trim() || null;
  const isProd = process.env.NODE_ENV === "production";

  type Cand = { rel: string; kind: "env" | "grandparent" | "monorepo" };
  const relCandidates: Cand[] = [];

  if (envRaw) {
    relCandidates.push({ rel: envRaw, kind: "env" });
    if (!isProd) {
      const grand = grandparentSiblingCandidate(envRaw);
      if (grand) relCandidates.push({ rel: grand, kind: "grandparent" });
      relCandidates.push({ rel: path.join(".."), kind: "monorepo" });
    }
  } else if (!isProd) {
    relCandidates.push({ rel: path.join(".."), kind: "monorepo" });
  }

  const triedPaths: string[] = [];
  let root: string | null = null;
  let winningIndex = -1;
  let winningKind: Cand["kind"] | null = null;

  for (let i = 0; i < relCandidates.length; i++) {
    const { rel, kind } = relCandidates[i];
    const abs = path.resolve(process.cwd(), rel);
    triedPaths.push(abs);
    if (await isDirectory(abs)) {
      root = abs;
      winningIndex = i;
      winningKind = kind;
      break;
    }
  }

  const devDefaultDotDot = !envRaw && !isProd && root !== null;
  const devGrandparentSiblingGuess =
    Boolean(envRaw) && !isProd && winningKind === "grandparent";
  const devFallbackToMonorepoRoot =
    Boolean(envRaw) && !isProd && winningKind === "monorepo";

  return {
    root,
    envRaw,
    triedPaths,
    devDefaultDotDot,
    devFallbackToMonorepoRoot,
    devGrandparentSiblingGuess,
  };
}

/** 後方互換: 解決したディレクトリのみ */
export async function resolveScanRoot(): Promise<string | null> {
  const { root } = await resolveScanRootState();
  return root;
}
