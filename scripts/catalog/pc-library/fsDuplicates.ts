/**
 * 重複ファイル（中身が同じファイル）を見つけて、整理の計画を作る。
 * 見つけ方: ① サイズが同じ ② 先頭・末尾の一部のハッシュが同じ ③ 全体の SHA-256 が同じ、の順に絞る（大きなファイルを全部読むのは最後の候補だけ）。
 * - ハードリンク（同じ実体）は重複としない（消しても容量は減らないため）。空のファイルは対象外（minSize 既定 1）。
 * - 走査から読み込みまでの間に変わったファイルは外す。verify: true なら、ハッシュが同じでも 1 バイトずつ比べて確かめる。
 * - planDedupe は「どれを残すか」を決めて削除（ごみ箱へ）の計画を返す。各グループで必ず 1 つ残し、全部消すことはない。実行は fsPlan の applyPlan（dry-run → 実行 → 取り消し）。
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import type { FsOp } from './fsPlan';
import type { ScanEntry } from './fsScan';

export type DupGroup = { size: number; hash: string; /** 相対パスの昇順。 */ files: ScanEntry[] };
export type DupOptions = {
  /** これより小さいファイルは対象外（既定 1 = 空のファイルだけ除く）。 */
  minSize?: number;
  /** 先頭・末尾から読む大きさ（既定 64KB）。 */
  quickBytes?: number;
  /** 1 バイトずつ比べて、同じと確認できたものだけをグループにする。 */
  verify?: boolean;
  onProgress?: (info: { stage: 'size' | 'quick' | 'full'; done: number; total: number }) => void;
  signal?: AbortSignal;
  /** 読めなかった・途中で変わったファイル。 */
  onSkip?: (entry: ScanEntry, reason: string) => void;
};

const byPath = (a: ScanEntry, b: ScanEntry) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
async function quickHash(abs: string, size: number, n: number): Promise<string> {
  const h = createHash('sha256').update(String(size));
  const fh = await open(abs, 'r');
  try {
    const buf = Buffer.alloc(Math.min(n, size));
    await fh.read(buf, 0, buf.length, 0);
    h.update(buf);
    if (size > n) {
      const tail = Buffer.alloc(Math.min(n, size - n));
      await fh.read(tail, 0, tail.length, size - tail.length); // 先頭と重ならない末尾
      h.update(tail);
    }
  } finally {
    await fh.close();
  }
  return h.digest('hex');
}
export async function fileHash(abs: string, signal?: AbortSignal): Promise<string> {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(abs, { signal })) h.update(chunk as Buffer);
  return h.digest('hex');
}
/** 2 つのファイルの中身が同じか、1 バイトずつ比べる。 */
export async function sameContent(a: string, b: string): Promise<boolean> {
  const [sa, sb] = await Promise.all([lstat(a), lstat(b)]);
  if (sa.size !== sb.size) return false;
  const [fa, fb] = [await open(a, 'r'), await open(b, 'r')];
  try {
    const [ba, bb] = [Buffer.alloc(1 << 20), Buffer.alloc(1 << 20)];
    for (let pos = 0; pos < sa.size; ) {
      const [ra, rb] = await Promise.all([fa.read(ba, 0, ba.length, pos), fb.read(bb, 0, bb.length, pos)]);
      if (ra.bytesRead !== rb.bytesRead || ra.bytesRead === 0 || !ba.subarray(0, ra.bytesRead).equals(bb.subarray(0, rb.bytesRead))) return false;
      pos += ra.bytesRead;
    }
    return true;
  } finally {
    await Promise.all([fa.close(), fb.close()]);
  }
}

/** 重複を探す（読み取りだけ）。無駄になっている容量が大きい順のグループを返す。 */
export async function findDuplicates(entries: readonly ScanEntry[], options: DupOptions = {}): Promise<DupGroup[]> {
  const minSize = Math.max(1, options.minSize ?? 1);
  const quick = options.quickBytes ?? 65536;
  const stop = () => {
    if (options.signal?.aborted) throw new Error('中断されました');
  };
  // ハードリンク（同じ dev:ino）は 1 つにまとめる
  const seenInode = new Set<string>();
  const files = [...entries].filter((e) => e.type === 'file' && e.size >= minSize).sort(byPath).filter((e) => {
    const k = `${e.dev}:${e.ino}`;
    if (e.ino && seenInode.has(k)) return false;
    seenInode.add(k);
    return true;
  });
  const bySize = new Map<number, ScanEntry[]>();
  for (const e of files) bySize.set(e.size, [...(bySize.get(e.size) ?? []), e]);
  const candidates = [...bySize.values()].filter((g) => g.length > 1);
  options.onProgress?.({ stage: 'size', done: candidates.length, total: candidates.length });

  const unchanged = async (e: ScanEntry) => {
    const st = await lstat(e.abs).catch(() => null);
    if (!st || !st.isFile() || st.size !== e.size || st.mtimeMs !== e.mtimeMs) {
      options.onSkip?.(e, st ? '走査のあとで変更されました' : '走査のあとで消えました');
      return false;
    }
    return true;
  };
  const group = async (list: ScanEntry[], key: (e: ScanEntry) => Promise<string>) => {
    const m = new Map<string, ScanEntry[]>();
    for (const e of list) {
      stop();
      if (!(await unchanged(e))) continue;
      try {
        const k = await key(e);
        m.set(k, [...(m.get(k) ?? []), e]);
      } catch (err) {
        options.onSkip?.(e, (err as Error).message);
      }
    }
    return [...m.entries()].filter(([, g]) => g.length > 1);
  };
  const out: DupGroup[] = [];
  let done = 0;
  for (const sizeGroup of candidates) {
    stop();
    for (const [, quickGroup] of await group(sizeGroup, (e) => quickHash(e.abs, e.size, quick))) {
      for (const [hash, full] of await group(quickGroup, (e) => fileHash(e.abs, options.signal))) {
        let members = full;
        if (options.verify) {
          const first = members[0]!;
          members = [first, ...(await Promise.all(members.slice(1).map(async (m) => ((await sameContent(first.abs, m.abs)) ? m : null)))).filter((m): m is ScanEntry => m !== null)];
        }
        if (members.length > 1) out.push({ size: sizeGroup[0]!.size, hash, files: members.sort(byPath) });
      }
    }
    options.onProgress?.({ stage: 'full', done: ++done, total: candidates.length });
  }
  return out.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1) || (a.files[0]!.path < b.files[0]!.path ? -1 : 1));
}

export type KeepRule = 'oldest' | 'newest' | 'shortestPath' | 'longestPath' | 'first' | { preferUnder: readonly string[]; then?: KeepRule };
function pickKeeper(files: readonly ScanEntry[], rule: KeepRule): ScanEntry {
  const tie = (a: ScanEntry, b: ScanEntry) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (typeof rule === 'object') {
    const preferred = files.filter((f) => rule.preferUnder.some((p) => f.path === p || f.path.startsWith(`${p.replace(/\/$/, '')}/`)));
    return pickKeeper(preferred.length ? preferred : files, rule.then ?? 'first');
  }
  const sorted = [...files].sort((a, b) => (rule === 'oldest' ? a.mtimeMs - b.mtimeMs : rule === 'newest' ? b.mtimeMs - a.mtimeMs : rule === 'shortestPath' ? a.path.length - b.path.length : rule === 'longestPath' ? b.path.length - a.path.length : 0) || tie(a, b));
  return sorted[0]!;
}
export type DedupePlan = { ops: FsOp[]; kept: { keep: ScanEntry; removed: ScanEntry[] }[]; /** 減る容量（バイト）。 */ savedBytes: number };
/** 整理の計画: 各グループで 1 つ残し、残りを削除（ごみ箱へ）か、別のフォルダへ移す。必ず 1 つ残る。 */
export function planDedupe(groups: readonly DupGroup[], options: { keep: KeepRule; action?: 'trash' | 'move'; /** action: 'move' のときの移動先フォルダ（元のパスを残す）。 */ moveTo?: string }): DedupePlan {
  if (options.action === 'move' && !options.moveTo) throw new Error('action: "move" には moveTo が必要です');
  const ops: FsOp[] = [];
  const kept: DedupePlan['kept'] = [];
  let savedBytes = 0;
  for (const g of groups) {
    if (g.files.length < 2) continue;
    const keep = pickKeeper(g.files, options.keep);
    const removed = g.files.filter((f) => f !== keep);
    for (const f of removed) ops.push(options.action === 'move' ? { op: 'move', from: f.path, to: `${options.moveTo!.replace(/\/+$/, '')}/${f.path}` } : { op: 'delete', from: f.path });
    kept.push({ keep, removed });
    savedBytes += g.size * removed.length;
  }
  return { ops, kept, savedBytes };
}
