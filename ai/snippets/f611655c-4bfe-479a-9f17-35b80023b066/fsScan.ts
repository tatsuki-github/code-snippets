/**
 * フォルダを走査してファイルの一覧を作る（読み取りだけ。何も変更しない）。
 * - 絞り込み: glob（* ** ? [abc] {a,b}）の include / exclude、深さ、種類、大きさ、更新日時。
 * - シンボリックリンクはたどらない（一覧には出し、中には入らない）。読めないフォルダは onError に渡して続ける。
 * - 並びは相対パスの昇順で、同じ入力なら同じ結果になる。パスは常に '/' 区切りの相対パス。
 * 重複検出・整理・同期・バックアップの世代管理など、ファイルを扱う処理の入口として使う。
 */
import { lstat, readdir, realpath } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';

export type ScanEntry = {
  /** 走査の起点からの相対パス（'/' 区切り）。 */
  path: string;
  abs: string;
  size: number;
  mtimeMs: number;
  type: 'file' | 'dir' | 'symlink' | 'other';
  /** 同じ実体（ハードリンク）の判定用。 */
  dev: number;
  ino: number;
};
export type ScanOptions = {
  /** 一致したものだけ（ファイル名だけの glob はどの深さでも、'/' を含む glob は相対パス全体に当てる）。 */
  include?: readonly string[];
  /** 一致したものは除く（フォルダが一致したら中も走査しない）。 */
  exclude?: readonly string[];
  /** 0 で起点の直下だけ。既定は無制限（最大 64）。 */
  maxDepth?: number;
  /** 既定は ['file']。 */
  types?: readonly ('file' | 'dir' | 'symlink')[];
  minSize?: number;
  maxSize?: number;
  /** この時刻より前・後に更新されたものだけ。 */
  modifiedBefore?: Date;
  modifiedAfter?: Date;
  /** 返す件数の上限（既定 1,000,000。超えたら例外）。 */
  limit?: number;
  /** 大文字小文字を区別しない（Windows・macOS のファイルを扱うとき）。 */
  ignoreCase?: boolean;
  onError?: (path: string, error: Error) => void;
  signal?: AbortSignal;
};
export class ScanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScanError';
  }
}

type Tok = { k: 'lit'; c: string } | { k: 'any' } | { k: 'set'; neg: boolean; items: ([string, string])[] } | { k: 'star' } | { k: 'gstar' } | { k: 'dstar' };
/** {a,b} を展開する（入れ子可・展開後の数は 64 まで）。 */
function expandBraces(glob: string): string[] {
  const i = glob.indexOf('{');
  if (i === -1) return [glob];
  let depth = 0;
  let end = -1;
  const commas: number[] = [];
  for (let j = i; j < glob.length; j++) {
    if (glob[j] === '{') depth++;
    else if (glob[j] === '}' && --depth === 0) {
      end = j;
      break;
    } else if (glob[j] === ',' && depth === 1) commas.push(j);
  }
  if (end === -1) throw new ScanError(`glob の { が閉じていません: ${glob}`);
  const parts: string[] = [];
  let from = i + 1;
  for (const c of [...commas, end]) {
    parts.push(glob.slice(from, c));
    from = c + 1;
  }
  const out = parts.flatMap((p) => expandBraces(glob.slice(0, i) + p + glob.slice(end + 1)));
  if (out.length > 64) throw new ScanError(`glob の {} の展開が多すぎます: ${glob}`);
  return out;
}
function tokenize(glob: string): Tok[][] {
  return expandBraces(glob).map((p) => {
    const toks: Tok[] = [];
    for (let i = 0; i < p.length; i++) {
      const c = p[i]!;
      if (c === '*') {
        if (p[i + 1] === '*') {
          while (p[i + 1] === '*') i++;
          if (p[i + 1] === '/') {
            i++;
            toks.push({ k: 'dstar' }); // ** / は 0 個以上のフォルダ
          } else toks.push({ k: 'gstar' });
        } else if (toks[toks.length - 1]?.k !== 'star') toks.push({ k: 'star' }); // 連続した * は 1 つにまとめる
      } else if (c === '?') toks.push({ k: 'any' });
      else if (c === '[') {
        const end = p.indexOf(']', i + 2);
        if (end === -1) throw new ScanError(`glob の [ が閉じていません: ${glob}`);
        let body = p.slice(i + 1, end);
        const neg = body.startsWith('!') || body.startsWith('^');
        if (neg) body = body.slice(1);
        const items: [string, string][] = [];
        for (let j = 0; j < body.length; j++) {
          if (body[j + 1] === '-' && j + 2 < body.length) {
            items.push([body[j]!, body[j + 2]!]);
            j += 2;
          } else items.push([body[j]!, body[j]!]);
        }
        toks.push({ k: 'set', neg, items });
        i = end;
      } else toks.push({ k: 'lit', c });
    }
    return toks;
  });
}
/**
 * glob の照合器を作る。* は '/' を除く任意の長さ、** は '/' を含む任意の長さ、** / は 0 個以上のフォルダ、? は '/' を除く 1 文字、[abc] [a-z] [!abc]、{a,b}。
 * 正規表現を使わない（* が続く glob でも、計算量は 入力の長さ × パターンの長さ に収まる）。
 */
export function globMatcher(glob: string, ignoreCase = false): (text: string) => boolean {
  if (!glob || glob.length > 500 || glob.includes('\0')) throw new ScanError(`glob が不正です: ${glob}`);
  const fold = (s: string) => (ignoreCase ? s.toLowerCase() : s);
  const alts = tokenize(glob);
  return (text) => {
    if (text.length > 4096) return false;
    const t = [...fold(text)];
    return alts.some((toks) => {
      // dp[j] = パターンの先頭 i 個で、文字列の先頭 j 文字に一致するか
      let dp: boolean[] = Array(t.length + 1).fill(false);
      dp[0] = true;
      for (const tok of toks) {
        const next: boolean[] = Array(t.length + 1).fill(false);
        if (tok.k === 'dstar') {
          // 0 文字、または「何文字か + '/'」
          let any = false;
          next[0] = dp[0]!;
          for (let j = 1; j <= t.length; j++) {
            any ||= dp[j - 1]!;
            next[j] = dp[j]! || (t[j - 1] === '/' && any);
          }
        } else if (tok.k === 'star' || tok.k === 'gstar') {
          next[0] = dp[0]!;
          for (let j = 1; j <= t.length; j++) next[j] = dp[j]! || (next[j - 1]! && (tok.k === 'gstar' || t[j - 1] !== '/'));
        } else {
          for (let j = 1; j <= t.length; j++) {
            if (!dp[j - 1]) continue;
            const ch = t[j - 1]!;
            if (tok.k === 'lit') next[j] = ch === fold(tok.c);
            else if (tok.k === 'any') next[j] = ch !== '/';
            else {
              const hit = tok.items.some(([lo, hi]) => ch >= fold(lo) && ch <= fold(hi));
              next[j] = ch !== '/' && hit !== tok.neg;
            }
          }
        }
        dp = next;
      }
      return dp[t.length]!;
    });
  };
}
/** glob の一覧に一致するか（ファイル名だけの glob はどの深さでも、'/' を含む glob は相対パス全体に当てる）。一覧が空なら null。 */
export const pathMatcher = (patterns: readonly string[] | undefined, ignoreCase = false): ((rel: string) => boolean) | null => toMatcher(patterns, ignoreCase);
const toMatcher = (patterns: readonly string[] | undefined, ignoreCase: boolean) => {
  const list = (patterns ?? []).map((p) => ({ m: globMatcher(p, ignoreCase), full: p.includes('/') }));
  return list.length ? (rel: string) => list.some(({ m, full }) => m(full ? rel : rel.slice(rel.lastIndexOf('/') + 1))) : null;
};

/** フォルダを走査する（非同期ジェネレーター。大きなフォルダでも少しずつ処理できる）。 */
export async function* scan(root: string, options: ScanOptions = {}): AsyncGenerator<ScanEntry> {
  const base = resolve(root);
  const rootStat = await lstat(base).catch(() => null);
  if (!rootStat?.isDirectory()) throw new ScanError(`フォルダではありません: ${root}`);
  const include = toMatcher(options.include, options.ignoreCase ?? false);
  const exclude = toMatcher(options.exclude, options.ignoreCase ?? false);
  const types = new Set(options.types ?? ['file']);
  const maxDepth = Math.min(options.maxDepth ?? 64, 64);
  const limit = options.limit ?? 1_000_000;
  let count = 0;
  const before = options.modifiedBefore?.getTime();
  const after = options.modifiedAfter?.getTime();

  async function* walk(dir: string, rel: string, depth: number): AsyncGenerator<ScanEntry> {
    if (options.signal?.aborted) throw new ScanError('中断されました');
    let names: string[];
    try {
      names = (await readdir(dir)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    } catch (e) {
      options.onError?.(rel || '.', e as Error);
      return;
    }
    for (const name of names) {
      const abs = join(dir, name);
      const path = rel ? `${rel}/${name}` : name;
      if (exclude?.(path)) continue;
      let st;
      try {
        st = await lstat(abs);
      } catch (e) {
        options.onError?.(path, e as Error);
        continue;
      }
      const type = st.isSymbolicLink() ? 'symlink' : st.isDirectory() ? 'dir' : st.isFile() ? 'file' : 'other';
      const wanted = type !== 'other' && types.has(type) && (!include || include(path)) && (before === undefined || st.mtimeMs < before) && (after === undefined || st.mtimeMs > after) && (type === 'dir' || ((options.minSize === undefined || st.size >= options.minSize) && (options.maxSize === undefined || st.size <= options.maxSize)));
      if (wanted) {
        if (++count > limit) throw new ScanError(`件数が上限（${limit}）を超えました。絞り込んでください`);
        yield { path, abs, size: st.size, mtimeMs: st.mtimeMs, type, dev: st.dev, ino: st.ino };
      }
      if (type === 'dir' && depth < maxDepth) yield* walk(abs, path, depth + 1); // シンボリックリンクの中には入らない
    }
  }
  yield* walk(base, '', 0);
}
export async function scanAll(root: string, options: ScanOptions = {}): Promise<ScanEntry[]> {
  const out: ScanEntry[] = [];
  for await (const e of scan(root, options)) out.push(e);
  return out;
}

export const humanSize = (bytes: number) => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${i === 0 ? v : v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
};
export const extensionOf = (path: string) => {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const i = base.lastIndexOf('.');
  return i > 0 ? base.slice(i + 1).toLowerCase() : '';
};
/** 一覧の集計: 件数・合計サイズ・拡張子別・大きい順・古い順。 */
export function summarize(entries: readonly ScanEntry[], top = 10) {
  const files = entries.filter((e) => e.type === 'file');
  const byExtension: Record<string, { count: number; bytes: number }> = {};
  for (const f of files) {
    const ext = extensionOf(f.path) || '(なし)';
    const e = (byExtension[ext] ??= { count: 0, bytes: 0 });
    e.count++;
    e.bytes += f.size;
  }
  return {
    files: files.length,
    dirs: entries.filter((e) => e.type === 'dir').length,
    bytes: files.reduce((s, f) => s + f.size, 0),
    byExtension,
    largest: [...files].sort((a, b) => b.size - a.size || (a.path < b.path ? -1 : 1)).slice(0, top),
    oldest: [...files].sort((a, b) => a.mtimeMs - b.mtimeMs || (a.path < b.path ? -1 : 1)).slice(0, top),
  };
}
/** 起点の外へ出ていないかの確認用（実パスで比較する。シンボリックリンクを経由して外を指すものを弾く）。 */
export async function isInside(root: string, target: string): Promise<boolean> {
  try {
    const r = await realpath(root);
    const t = await realpath(target);
    return t === r || t.startsWith(r + sep);
  } catch {
    return false;
  }
}
