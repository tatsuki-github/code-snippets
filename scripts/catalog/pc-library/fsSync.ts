/**
 * 2 つのフォルダの差分を調べて、同期の計画を作る（片方向: コピー元 → コピー先）。
 * - diffTrees: 追加（元にだけある）・変更（サイズか更新日時が違う）・削除対象（先にだけある）・同じ、に分ける。計算だけでファイルは触らない。
 *   更新日時は FAT など粗い時計に合わせて誤差（既定 2 秒）を許す。ファイル名の大文字小文字を区別しない比較もできる。
 * - planSync: mode 'update' は追加と更新だけ、'mirror' は先にだけあるものも削除（ごみ箱へ）して完全にそろえる。
 *   更新で置き換える先のファイルは、ごみ箱に退避されるので取り消せる。コピーは更新日時を引き継ぐので、次の比較で「変更あり」にならない。
 * - 計画を実行するのは fsPlan の applyPlan（コピー先を起点にして、コピー元を sourceRoots に渡す。dry-run → 実行 → undo）。
 * 内容の比較（ハッシュ）が必要なときは changedByHash で、更新日時だけが違うものを絞り込める。
 */
import type { FsOp } from './fsPlan';
import type { ScanEntry } from './fsScan';

export type SyncDiff = {
  /** コピー元にだけある。 */
  added: ScanEntry[];
  /** どちらにもあり、サイズか更新日時が違う。 */
  changed: { src: ScanEntry; dst: ScanEntry }[];
  /** コピー先にだけある。 */
  removed: ScanEntry[];
  same: number;
};
export type DiffOptions = {
  /** 'size-mtime'（既定）: サイズと更新日時。'size': サイズだけ。 */
  compare?: 'size-mtime' | 'size';
  /** 更新日時の誤差（ミリ秒）。既定 2000（FAT は 2 秒刻み）。 */
  mtimeToleranceMs?: number;
  /** ファイル名の大文字小文字を区別しない（Windows・macOS）。 */
  caseInsensitive?: boolean;
};
const byPath = (a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/** 差分を調べる（ファイルだけが対象）。 */
export function diffTrees(src: readonly ScanEntry[], dst: readonly ScanEntry[], options: DiffOptions = {}): SyncDiff {
  const key = (p: string) => (options.caseInsensitive ? p.normalize('NFC').toLowerCase() : p.normalize('NFC'));
  const tol = options.mtimeToleranceMs ?? 2000;
  const files = (xs: readonly ScanEntry[]) => xs.filter((e) => e.type === 'file');
  const dstMap = new Map(files(dst).map((e) => [key(e.path), e]));
  const out: SyncDiff = { added: [], changed: [], removed: [], same: 0 };
  const seen = new Set<string>();
  for (const s of [...files(src)].sort(byPath)) {
    const k = key(s.path);
    seen.add(k);
    const d = dstMap.get(k);
    if (!d) out.added.push(s);
    else if (s.size !== d.size || (options.compare !== 'size' && Math.abs(s.mtimeMs - d.mtimeMs) > tol)) out.changed.push({ src: s, dst: d });
    else out.same++;
  }
  out.removed = [...dstMap].filter(([k]) => !seen.has(k)).map(([, e]) => e).sort(byPath);
  return out;
}

/** 更新日時だけが違うもの（サイズが同じ）を、中身のハッシュで見直して、本当に違うものだけを残す。 */
export async function changedByHash(diff: SyncDiff, hashOf: (abs: string) => Promise<string>): Promise<SyncDiff> {
  const changed: SyncDiff['changed'] = [];
  let same = diff.same;
  for (const c of diff.changed) {
    if (c.src.size === c.dst.size && (await hashOf(c.src.abs)) === (await hashOf(c.dst.abs))) same++;
    else changed.push(c);
  }
  return { ...diff, changed, same };
}

export type SyncPlan = { ops: FsOp[]; counts: { copy: number; update: number; delete: number }; bytes: number };
/**
 * 同期の計画。コピー先を起点にして実行する（applyPlan(dstRoot, ops, { sourceRoots: [srcRoot], dryRun: false })）。
 * srcRoot はコピー元のフォルダの絶対パス（コピー元の ScanEntry.abs でもよい）。
 */
export function planSync(diff: SyncDiff, options: { mode: 'update' | 'mirror'; /** コピー元の起点（絶対パス）。 */ srcRoot: string }): SyncPlan {
  const root = options.srcRoot.replace(/\/+$/, '');
  const ops: FsOp[] = [];
  let bytes = 0;
  for (const s of diff.added) {
    ops.push({ op: 'copy', from: `${root}/${s.path}`, to: s.path, preserveTimes: true });
    bytes += s.size;
  }
  for (const { src } of diff.changed) {
    ops.push({ op: 'copy', from: `${root}/${src.path}`, to: src.path, overwrite: true, preserveTimes: true });
    bytes += src.size;
  }
  if (options.mode === 'mirror') for (const r of diff.removed) ops.push({ op: 'delete', from: r.path });
  return { ops, counts: { copy: diff.added.length, update: diff.changed.length, delete: options.mode === 'mirror' ? diff.removed.length : 0 }, bytes };
}
