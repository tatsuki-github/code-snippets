/**
 * ファイル操作（移動・コピー・削除・フォルダ作成）を「計画」として扱う。リネーム・仕分け・重複の整理・世代管理・同期は、この計画を作って渡す。
 *
 *   計画を作る → checkPlan（実行前の検査: 範囲外・上書き・衝突・存在しない元） → applyPlan（既定は dry-run） → 取り消し（undo）
 *
 * - 既定は dry-run（何も変更せず、何が起きるかを返す）。実際に実行するには dryRun: false を明示する。
 * - 実行の前に計画全体を検査し、1 つでも問題があれば何も実行しない（途中まで実行された状態にしない）。
 * - 上書きしない。移動・コピー先がすでにあれば拒否（コピーだけは overwrite: true で、既存のものをごみ箱へ退避して置き換える）。
 * - 削除は「ごみ箱フォルダへの移動」（既定は起点の中の .fsplan-trash/日時/）。完全に消すのは permanentDelete: true を明示したときだけ。
 * - すべての操作を日記（journal）に残し、undo で逆順に元へ戻せる。journalPath を渡すと、1 件ごとにファイルへ追記する（途中で止まっても残る）。
 * - 起点（root）の外・'..'・絶対パス・シンボリックリンク経由で外へ出る指定は拒否する。コピー元だけは sourceRoots に挙げたフォルダの絶対パスを許す。
 */
import { appendFile, copyFile, cp, lstat, mkdir, readFile, realpath, rename, rm, rmdir, utimes } from 'node:fs/promises';
import { constants } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';

export type FsOp =
  | { op: 'mkdir'; to: string }
  | { op: 'move'; from: string; to: string }
  /** from は起点の中の相対パス（sourceRoots にあるフォルダの中なら絶対パスも可）。 */
  | { op: 'copy'; from: string; to: string; overwrite?: boolean; /** コピー元の更新日時を引き継ぐ（同期で、次回また「変更あり」にならないように）。 */ preserveTimes?: boolean }
  /** ごみ箱へ移す（permanentDelete のときだけ完全に削除）。 */
  | { op: 'delete'; from: string };
export type PlanProblemCode = 'bad_path' | 'outside_root' | 'source_missing' | 'dest_exists' | 'duplicate_dest' | 'case_collision' | 'same_path' | 'into_itself' | 'source_not_allowed' | 'not_file' | 'parent_not_dir' | 'parent_moved';
export type PlanProblem = { index: number; code: PlanProblemCode; message: string };
export type ApplyOptions = {
  /** 既定 true。実行するには false を渡す。 */
  dryRun?: boolean;
  /** ごみ箱（起点からの相対パス）。既定 .fsplan-trash */
  trashDir?: string;
  /** 1 件ごとに日記（JSON Lines）を追記するファイル。 */
  journalPath?: string;
  /** コピー元として絶対パスを許すフォルダ。 */
  sourceRoots?: readonly string[];
  /** true のとき、delete は完全に削除する（取り消せない）。 */
  permanentDelete?: boolean;
  onProgress?: (done: number, total: number, op: FsOp) => void;
  signal?: AbortSignal;
};
export type JournalEntry = { at: string; op: FsOp; /** ごみ箱へ退避した先（root からの相対）。 */ trashed?: string; /** 実行で作ったフォルダ（root からの相対）。 */ createdDirs?: string[]; /** 上書きで退避した既存のもの。 */ replacedTo?: string };
export type ApplyResult = { dryRun: boolean; total: number; journal: JournalEntry[]; /** 実行中に止まったとき。 */ failed?: { index: number; error: string }; preview: string[] };
export class PlanError extends Error {
  constructor(readonly problems: PlanProblem[]) {
    super(`ファイル操作の計画に問題があります（${problems.length} 件）: ${problems.slice(0, 3).map((p) => `#${p.index + 1} ${p.message}`).join(' / ')}`);
    this.name = 'PlanError';
  }
}

const DEFAULT_TRASH = '.fsplan-trash';
const nfc = (s: string) => s.normalize('NFC');
/** 相対パスの形を検査して正規化する（'/' 区切り・'..' なし・絶対でない）。不正なら null。 */
export function cleanRel(p: unknown): string | null {
  if (typeof p !== 'string' || !p || p.length > 1024 || /[\0\\]/.test(p) || p.startsWith('/') || /^[A-Za-z]:/.test(p)) return null;
  const parts = p.split('/').filter((x) => x !== '' && x !== '.');
  if (!parts.length || parts.some((x) => x === '..')) return null;
  return parts.join('/');
}
const exists = (abs: string) => lstat(abs).then((s) => s, () => null);

/** 計画を検査する（ファイルシステムは読むだけ）。問題がなければ空の配列。 */
export async function checkPlan(root: string, ops: readonly FsOp[], options: ApplyOptions = {}): Promise<PlanProblem[]> {
  const base = resolve(root);
  const realBase = await realpath(base).catch(() => null);
  if (!realBase) return [{ index: 0, code: 'bad_path', message: `起点のフォルダがありません: ${root}` }];
  const trash = cleanRel(options.trashDir ?? DEFAULT_TRASH) ?? DEFAULT_TRASH;
  const sourceRoots = await Promise.all((options.sourceRoots ?? []).map((r) => realpath(resolve(r)).catch(() => null)));
  const problems: PlanProblem[] = [];
  const virt = new Map<string, boolean>(); // 計画を順に実行したあとの存在（起点からの相対パス）
  const created = new Map<string, string>(); // この計画が作るパス（小文字・NFC）→ 元の表記
  const gone: string[] = []; // 移動・削除されて、中のパスが使えなくなったフォルダ
  const files = new Set<string>(); // この計画がファイルとして置くパス
  const add = (index: number, code: PlanProblemCode, message: string) => problems.push({ index, code, message });
  const present = async (rel: string) => {
    if (virt.has(rel)) return virt.get(rel)!;
    const v = !!(await exists(join(base, rel)));
    virt.set(rel, v);
    return v;
  };
  /** 実パスが起点の中か（シンボリックリンクで外へ出ていないか）。まだないパスは、あるところまでの親で見る。 */
  const inside = async (rel: string) => {
    let cur = join(base, rel);
    for (;;) {
      const r = await realpath(cur).catch(() => null);
      if (r) return r === realBase || r.startsWith(realBase + sep);
      const up = dirname(cur);
      if (up === cur) return false;
      cur = up;
    }
  };
  const underTrash = (rel: string) => rel === trash || rel.startsWith(`${trash}/`);

  for (const [index, op] of ops.entries()) {
    const fromRaw = 'from' in op ? op.from : undefined;
    const toRaw = 'to' in op ? op.to : undefined;
    let from: string | null = null;
    if (fromRaw !== undefined) {
      if (typeof fromRaw === 'string' && isAbsolute(fromRaw)) {
        if (op.op !== 'copy') {
          add(index, 'bad_path', `絶対パスを指定できるのはコピー元だけです: ${fromRaw}`);
          continue;
        }
        const real = await realpath(fromRaw).catch(() => null);
        if (!real || !sourceRoots.some((r) => r && (real === r || real.startsWith(r + sep)))) {
          add(index, 'source_not_allowed', `コピー元は sourceRoots のフォルダの中にしてください: ${fromRaw}`);
          continue;
        }
        const st = await exists(fromRaw);
        if (!st?.isFile()) add(index, st ? 'not_file' : 'source_missing', `コピー元のファイルがありません: ${fromRaw}`);
      } else {
        from = cleanRel(fromRaw);
        if (!from || underTrash(from)) {
          add(index, 'bad_path', `パスが不正です: ${String(fromRaw)}`);
          continue;
        }
        if (!(await inside(from))) {
          add(index, 'outside_root', `起点の外を指しています（シンボリックリンク）: ${from}`);
          continue;
        }
        if (gone.some((g) => from === g || from!.startsWith(`${g}/`))) {
          add(index, 'parent_moved', `前の操作で移動・削除されたフォルダの中です: ${from}`);
          continue;
        }
        if (!(await present(from))) {
          add(index, 'source_missing', `元のファイルがありません: ${from}`);
          continue;
        }
        if (op.op === 'copy' && !(await exists(join(base, from)))?.isFile()) {
          add(index, 'not_file', `コピーできるのはファイルだけです: ${from}`);
          continue;
        }
      }
    }
    let to: string | null = null;
    if (toRaw !== undefined) {
      to = cleanRel(toRaw);
      if (!to || underTrash(to)) {
        add(index, 'bad_path', `パスが不正です: ${String(toRaw)}`);
        continue;
      }
      if (!(await inside(to))) {
        add(index, 'outside_root', `起点の外を指しています: ${to}`);
        continue;
      }
      // 親がファイルだったら作れない
      const parts = to.split('/');
      let parentBad = false;
      for (let i = 1; i < parts.length && !parentBad; i++) {
        const p = parts.slice(0, i).join('/');
        if (files.has(p)) parentBad = true; // この計画が先にファイルとして置くパス
        else if (await present(p)) {
          const st = await exists(join(base, p));
          if (st && !st.isDirectory()) parentBad = true;
        }
      }
      if (parentBad) {
        add(index, 'parent_not_dir', `親がフォルダではありません: ${to}`);
        continue;
      }
      if (gone.some((g) => to === g || to!.startsWith(`${g}/`))) {
        add(index, 'parent_moved', `前の操作で移動・削除されたフォルダの中です: ${to}`);
        continue;
      }
    }
    switch (op.op) {
      case 'mkdir':
        if (await present(to!)) {
          const st = await exists(join(base, to!));
          if (st && !st.isDirectory()) add(index, 'dest_exists', `同じ名前のファイルがあります: ${to}`);
        }
        virt.set(to!, true);
        break;
      case 'delete':
        if (from) {
          virt.set(from, false);
          if ((await exists(join(base, from)))?.isDirectory()) gone.push(from);
        }
        break;
      case 'move':
      case 'copy': {
        if (from && from === to) {
          add(index, 'same_path', `元と先が同じです: ${from}`);
          break;
        }
        if (op.op === 'move' && from && to!.startsWith(`${from}/`)) {
          add(index, 'into_itself', `自分自身の中へは移動できません: ${from} → ${to}`);
          break;
        }
        const key = nfc(to!).toLowerCase();
        const other = created.get(key);
        if (other !== undefined) {
          add(index, other === to ? 'duplicate_dest' : 'case_collision', other === to ? `同じ移動先が複数あります: ${to}` : `大文字小文字だけが違う移動先が複数あります: ${other} / ${to}`);
          break;
        }
        const overwrite = op.op === 'copy' && op.overwrite === true;
        if (await present(to!)) {
          if (!overwrite) {
            add(index, 'dest_exists', `移動先がすでにあります（上書きしません）: ${to}`);
            break;
          }
        }
        created.set(key, to!);
        files.add(to!);
        virt.set(to!, true);
        if (op.op === 'move' && from) {
          virt.set(from, false);
          if ((await exists(join(base, from)))?.isDirectory()) gone.push(from);
        }
        break;
      }
    }
  }
  return problems;
}

const stamp = () => `${new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15)}Z-${randomBytes(2).toString('hex')}`;
const describeOp = (op: FsOp) => (op.op === 'mkdir' ? `mkdir  ${op.to}` : op.op === 'delete' ? `delete ${op.from}` : `${op.op.padEnd(6)} ${op.from} -> ${op.to}${op.op === 'copy' && op.overwrite ? ' (上書き)' : ''}`);
/** 計画を人が読める一覧にする。 */
export const formatPlan = (ops: readonly FsOp[]) => ops.map((o, i) => `${String(i + 1).padStart(4)}. ${describeOp(o)}`).join('\n');

async function moveFile(src: string, dst: string) {
  await mkdir(dirname(dst), { recursive: true });
  try {
    await rename(src, dst);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
    await cp(src, dst, { recursive: true, errorOnExist: true, force: false }); // 別のドライブへは、コピーしてから消す
    await rm(src, { recursive: true });
  }
}
/** なかったフォルダを作り、作ったものを返す（取り消しで空なら消すため）。 */
async function ensureDirs(base: string, rel: string): Promise<string[]> {
  const parts = rel.split('/').slice(0, -1);
  const made: string[] = [];
  for (let i = 1; i <= parts.length; i++) {
    const p = parts.slice(0, i).join('/');
    if (!(await exists(join(base, p)))) {
      await mkdir(join(base, p));
      made.push(p);
    }
  }
  return made;
}

/**
 * 計画を実行する。既定は dry-run（何も変更せず、実行内容の一覧を返す）。
 * 検査で問題があれば PlanError（何も実行しない）。実行中に問題が起きたら、そこで止めて failed と、ここまでの journal を返す。
 */
export async function applyPlan(root: string, ops: readonly FsOp[], options: ApplyOptions = {}): Promise<ApplyResult> {
  const dryRun = options.dryRun !== false;
  const base = resolve(root);
  const problems = await checkPlan(base, ops, options);
  if (problems.length) throw new PlanError(problems);
  const preview = ops.map(describeOp);
  if (dryRun) return { dryRun: true, total: ops.length, journal: [], preview };
  const trash = cleanRel(options.trashDir ?? DEFAULT_TRASH) ?? DEFAULT_TRASH;
  const runStamp = stamp();
  const journal: JournalEntry[] = [];
  const record = async (e: JournalEntry) => {
    journal.push(e);
    if (options.journalPath) await appendFile(options.journalPath, `${JSON.stringify(e)}\n`);
  };
  for (const [index, op] of ops.entries()) {
    if (options.signal?.aborted) return { dryRun: false, total: ops.length, journal, failed: { index, error: '中断されました' }, preview };
    try {
      const entry: JournalEntry = { at: new Date().toISOString(), op };
      const dest = 'to' in op ? op.to : undefined;
      const to = dest ? cleanRel(dest)! : undefined;
      const from = 'from' in op && !isAbsolute(op.from) ? cleanRel(op.from)! : undefined;
      // 実行の直前にもう一度、状態を確かめる（検査のあとで変わっていないか）
      if (from && !(await exists(join(base, from)))) throw new Error(`元のファイルがなくなりました: ${from}`);
      if (op.op === 'mkdir') {
        const made = await ensureDirs(base, `${to}/x`);
        entry.createdDirs = made;
      } else if (op.op === 'delete') {
        if (options.permanentDelete) await rm(join(base, from!), { recursive: true });
        else {
          const t = `${trash}/${runStamp}/${from}`;
          await mkdir(dirname(join(base, t)), { recursive: true });
          await moveFile(join(base, from!), join(base, t));
          entry.trashed = t;
        }
      } else {
        const existing = await exists(join(base, to!));
        if (existing && !(op.op === 'copy' && op.overwrite)) throw new Error(`移動先がすでにあります: ${to}`);
        entry.createdDirs = await ensureDirs(base, to!);
        if (existing) {
          const t = `${trash}/${runStamp}/${to}`;
          await mkdir(dirname(join(base, t)), { recursive: true });
          await moveFile(join(base, to!), join(base, t));
          entry.replacedTo = t;
        }
        if (op.op === 'move') await moveFile(join(base, from!), join(base, to!));
        else {
          const src = from ? join(base, from) : op.from;
          await copyFile(src, join(base, to!), constants.COPYFILE_EXCL);
          if (op.preserveTimes) {
            const st = await lstat(src);
            await utimes(join(base, to!), st.atime, st.mtime);
          }
        }
      }
      await record(entry);
      options.onProgress?.(index + 1, ops.length, op);
    } catch (e) {
      return { dryRun: false, total: ops.length, journal, failed: { index, error: (e as Error).message }, preview };
    }
  }
  return { dryRun: false, total: ops.length, journal, preview };
}

/** 日記（JSON Lines）を読む。 */
export async function readJournal(path: string): Promise<JournalEntry[]> {
  return (await readFile(path, 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l) as JournalEntry);
}
/**
 * 実行を取り消す（日記を逆順にたどって元へ戻す）。元の場所にほかのものがあるなど、戻せないものは failed に入れて続ける。
 * ごみ箱へ移した削除・上書きで退避したものも戻る（permanentDelete は戻せない）。
 */
export async function undo(root: string, journal: readonly JournalEntry[]): Promise<{ undone: number; failed: { index: number; error: string }[] }> {
  const base = resolve(root);
  const failed: { index: number; error: string }[] = [];
  let undone = 0;
  for (let i = journal.length - 1; i >= 0; i--) {
    const e = journal[i]!;
    try {
      const op = e.op;
      const safe = (p: string) => {
        const c = cleanRel(p);
        if (!c) throw new Error(`パスが不正です: ${p}`);
        return c;
      };
      if (op.op === 'move') {
        if (await exists(join(base, safe(op.from)))) throw new Error(`元の場所にすでに何かあります: ${op.from}`);
        await moveFile(join(base, safe(op.to)), join(base, safe(op.from)));
      } else if (op.op === 'copy') {
        await rm(join(base, safe(op.to))); // コピーしてできたものを消す
        if (e.replacedTo) await moveFile(join(base, safe(e.replacedTo)), join(base, safe(op.to)));
      } else if (op.op === 'delete') {
        if (!e.trashed) throw new Error('完全に削除したものは戻せません');
        if (await exists(join(base, safe(op.from)))) throw new Error(`元の場所にすでに何かあります: ${op.from}`);
        await moveFile(join(base, safe(e.trashed)), join(base, safe(op.from)));
      }
      for (const d of [...(e.createdDirs ?? [])].reverse()) await rmdir(join(base, safe(d))).catch(() => {}); // 空なら消す
      undone++;
    } catch (err) {
      failed.push({ index: i, error: (err as Error).message });
    }
  }
  return { undone, failed };
}
