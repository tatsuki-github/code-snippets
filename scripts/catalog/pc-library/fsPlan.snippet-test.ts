import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyPlan, checkPlan, cleanRel, formatPlan, PlanError, readJournal, undo, type FsOp, type PlanProblemCode } from './fsPlan';

let root = '';
let outside = '';
const put = async (rel: string, content = rel) => {
  await mkdir(join(root, rel, '..'), { recursive: true });
  await writeFile(join(root, rel), content);
};
const tree = async (dir = root, rel = ''): Promise<string[]> => {
  const out: string[] = [];
  for (const name of (await readdir(join(dir, rel))).sort()) {
    const p = rel ? `${rel}/${name}` : name;
    if ((await stat(join(dir, p))).isDirectory()) out.push(`${p}/`, ...(await tree(dir, p)));
    else out.push(p);
  }
  return out;
};
const userTree = async () => (await tree()).filter((p) => !p.startsWith('.fsplan-trash'));
const codes = async (ops: FsOp[], options = {}) => (await checkPlan(root, ops, options)).map((p) => p.code);
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'fsplan-'));
  outside = await mkdtemp(join(tmpdir(), 'fsplan-out-'));
  await put('a.txt');
  await put('b.txt');
  await put('dir/c.txt');
  await put('日本語/資料.pdf');
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

describe('cleanRel', () => {
  it('相対パスだけを通し、正規化する', () => {
    expect(cleanRel('a/b.txt')).toBe('a/b.txt');
    expect(cleanRel('./a//b/./c')).toBe('a/b/c');
    for (const bad of ['', '/etc/passwd', '../x', 'a/../b', 'a/..', 'C:/x', 'c:x', 'a\\b', 'a\0b', '.', './', 'x'.repeat(1025), 12, null, undefined]) expect(cleanRel(bad), String(bad)).toBeNull();
  });
});

describe('検査（checkPlan）', () => {
  it('問題のない計画は空', async () => {
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'x/a.txt' }, { op: 'copy', from: 'b.txt', to: 'b2.txt' }, { op: 'delete', from: 'dir/c.txt' }, { op: 'mkdir', to: 'new/sub' }])).toEqual([]);
  });
  it('元がない・先がある（上書きしない）・同じパス・自分の中への移動', async () => {
    const c = async (op: FsOp) => (await codes([op]))[0];
    expect(await c({ op: 'move', from: 'nothing.txt', to: 'x.txt' })).toBe('source_missing');
    expect(await c({ op: 'delete', from: 'nothing.txt' })).toBe('source_missing');
    expect(await c({ op: 'move', from: 'a.txt', to: 'b.txt' })).toBe('dest_exists');
    expect(await c({ op: 'copy', from: 'a.txt', to: 'b.txt' })).toBe('dest_exists');
    expect(await c({ op: 'move', from: 'a.txt', to: 'a.txt' })).toBe('same_path');
    expect(await c({ op: 'move', from: 'dir', to: 'dir/sub/dir' })).toBe('into_itself');
    expect(await c({ op: 'copy', from: 'dir', to: 'dircopy' })).toBe('not_file'); // コピーはファイルだけ
    expect(await c({ op: 'mkdir', to: 'a.txt' })).toBe('dest_exists');
    expect(await codes([{ op: 'mkdir', to: 'dir' }])).toEqual([]); // すでにあるフォルダは問題なし
    expect(await c({ op: 'copy', from: 'a.txt', to: 'b.txt', overwrite: true } as FsOp)).toBeUndefined(); // 上書きは明示したときだけ
  });
  it('不正なパス: 範囲外・絶対・.. ・バックスラッシュ・ごみ箱の中', async () => {
    for (const to of ['../x', '/tmp/x', 'a/../../x', 'a\\b', '.fsplan-trash/x']) expect(await codes([{ op: 'move', from: 'a.txt', to }]), to).toEqual(['bad_path']);
    expect(await codes([{ op: 'move', from: '/etc/passwd', to: 'x' }])).toEqual(['bad_path']);
    expect(await codes([{ op: 'delete', from: '.fsplan-trash' }])).toEqual(['bad_path']);
    expect((await checkPlan(join(root, 'nothing'), [{ op: 'mkdir', to: 'x' }]))[0]!.code).toBe('bad_path');
  });
  it('計画の中での重複: 同じ移動先・大文字小文字だけの違い・親がファイル', async () => {
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'x/f.txt' }, { op: 'move', from: 'b.txt', to: 'x/f.txt' }])).toEqual(['duplicate_dest']);
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'x/F.txt' }, { op: 'move', from: 'b.txt', to: 'x/f.txt' }])).toEqual(['case_collision']);
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'b.txt/inside.txt' }])).toEqual(['parent_not_dir']);
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'p' }, { op: 'move', from: 'b.txt', to: 'p/inside.txt' }])).toEqual(['parent_not_dir']); // 先に置くファイルの下
  });
  it('NFC / NFD の違い（Mac のファイル名）も同じ名前として衝突を見つける', async () => {
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'x/\u30AC.txt' }, { op: 'move', from: 'b.txt', to: 'x/\u30AB\u3099.txt' }])).toEqual(['case_collision']);
  });
  it('順序を考慮する: 玉突き（b→c の後に a→b）は通り、入れ替え（a↔b）と順序違いは拒否する', async () => {
    expect(await codes([{ op: 'move', from: 'b.txt', to: 'c.txt' }, { op: 'move', from: 'a.txt', to: 'b.txt' }])).toEqual([]);
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'b.txt' }, { op: 'move', from: 'b.txt', to: 'c.txt' }])).toEqual(['dest_exists']);
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'b.txt' }, { op: 'move', from: 'b.txt', to: 'a.txt' }])).toEqual(['dest_exists', 'dest_exists']); // 入れ替えは、どちらの先も「ある」
    // 移動したあとの元のパスは、別のファイルの置き場所にできる
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'z.txt' }, { op: 'copy', from: 'b.txt', to: 'a.txt' }])).toEqual([]);
    // 消えたあとのパスをもう一度使えない
    expect(await codes([{ op: 'delete', from: 'a.txt' }, { op: 'move', from: 'a.txt', to: 'q.txt' }])).toEqual(['source_missing']);
  });
  it('フォルダを移動・削除したあとの中身は使えない', async () => {
    expect(await codes([{ op: 'move', from: 'dir', to: 'dir2' }, { op: 'move', from: 'dir/c.txt', to: 'c.txt' }])).toEqual(['parent_moved']);
    expect(await codes([{ op: 'delete', from: 'dir' }, { op: 'move', from: 'a.txt', to: 'dir/a.txt' }])).toEqual(['parent_moved']);
  });
  it('シンボリックリンク経由で起点の外へ出る指定は拒否する', async () => {
    await symlink(outside, join(root, 'escape'));
    await put('inside.txt');
    await symlink(outside, join(root, 'dir/escape2'));
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'escape/stolen.txt' }])).toEqual(['outside_root']);
    expect(await codes([{ op: 'move', from: 'a.txt', to: 'dir/escape2/deep/stolen.txt' }])).toEqual(['outside_root']);
    expect(await codes([{ op: 'delete', from: 'escape/anything' }])).toEqual(['outside_root']);
    expect(await codes([{ op: 'mkdir', to: 'escape/newdir' }])).toEqual(['outside_root']);
  });
  it('コピー元の絶対パスは sourceRoots の中のファイルだけ（コピー以外では不可）', async () => {
    await writeFile(join(outside, 'in.txt'), 'x');
    const op = (from: string): FsOp => ({ op: 'copy', from, to: 'copied.txt' });
    expect(await codes([op(join(outside, 'in.txt'))])).toEqual(['source_not_allowed']);
    expect(await codes([op(join(outside, 'in.txt'))], { sourceRoots: [outside] })).toEqual([]);
    expect(await codes([op(join(outside, 'missing.txt'))], { sourceRoots: [outside] })).toEqual(['source_not_allowed']);
    expect(await codes([op(join(outside, '..', 'x'))], { sourceRoots: [outside] })).toEqual(['source_not_allowed']);
    expect(await codes([op(outside)], { sourceRoots: [outside] })).toEqual(['not_file']); // フォルダそのもの
    expect(await codes([{ op: 'move', from: join(outside, 'in.txt'), to: 'm.txt' }], { sourceRoots: [outside] })).toEqual(['bad_path']);
    await symlink('/etc/hostname', join(outside, 'link.txt'));
    expect(await codes([op(join(outside, 'link.txt'))], { sourceRoots: [outside] })).toEqual(['source_not_allowed']); // 実パスが範囲外
  });
});

describe('実行（applyPlan）', () => {
  const plan: FsOp[] = [
    { op: 'mkdir', to: '整理済み/2026' },
    { op: 'move', from: 'a.txt', to: '整理済み/2026/a.txt' },
    { op: 'copy', from: 'b.txt', to: 'backup/b.txt' },
    { op: 'delete', from: 'dir/c.txt' },
  ];
  it('既定は dry-run: 何も変更せず、実行内容の一覧を返す', async () => {
    const before = await tree();
    const r = await applyPlan(root, plan);
    expect(r).toMatchObject({ dryRun: true, total: 4, journal: [] });
    expect(r.preview).toEqual(['mkdir  整理済み/2026', 'move   a.txt -> 整理済み/2026/a.txt', 'copy   b.txt -> backup/b.txt', 'delete dir/c.txt']);
    expect(await tree()).toEqual(before);
    expect((await applyPlan(root, plan, { dryRun: true })).dryRun).toBe(true);
    expect(formatPlan(plan).split('\n')[1]).toBe('   2. move   a.txt -> 整理済み/2026/a.txt');
  });
  it('dryRun: false で実行: 移動・コピー・フォルダ作成・削除（ごみ箱へ）。親のフォルダは作られる', async () => {
    const r = await applyPlan(root, plan, { dryRun: false });
    expect(r.failed).toBeUndefined();
    expect(r.journal).toHaveLength(4);
    expect(await userTree()).toEqual(['b.txt', 'backup/', 'backup/b.txt', 'dir/', '整理済み/', '整理済み/2026/', '整理済み/2026/a.txt', '日本語/', '日本語/資料.pdf']);
    expect(await readFile(join(root, '整理済み/2026/a.txt'), 'utf8')).toBe('a.txt');
    expect(r.journal[3]!.trashed).toMatch(/^\.fsplan-trash\/\d{8}T\d{6}Z-[0-9a-f]{4}\/dir\/c\.txt$/);
    expect(await readFile(join(root, r.journal[3]!.trashed!), 'utf8')).toBe('dir/c.txt'); // 消さずにごみ箱にある
  });
  it('1 つでも問題があれば何も実行しない（途中まで実行された状態にしない）', async () => {
    const before = await tree();
    await expect(applyPlan(root, [{ op: 'move', from: 'a.txt', to: 'ok/a.txt' }, { op: 'move', from: 'b.txt', to: 'dir/c.txt' }], { dryRun: false })).rejects.toThrow(PlanError);
    expect(await tree()).toEqual(before);
    const err = (await applyPlan(root, [{ op: 'move', from: 'nothing', to: 'x' }]).catch((e: unknown) => e)) as PlanError;
    expect(err.problems[0]).toMatchObject({ index: 0, code: 'source_missing' });
    expect(err.message).toContain('#1');
  });
  it('取り消し（undo）: 移動・コピー・削除・作ったフォルダがすべて元に戻る', async () => {
    const before = await tree();
    const r = await applyPlan(root, plan, { dryRun: false });
    const u = await undo(root, r.journal);
    expect(u).toEqual({ undone: 4, failed: [] });
    expect((await tree()).filter((p) => !p.startsWith('.fsplan-trash'))).toEqual(before);
    expect(await readFile(join(root, 'dir/c.txt'), 'utf8')).toBe('dir/c.txt');
    expect(existsSync(join(root, '整理済み'))).toBe(false); // 作ったフォルダも空なら消える
  });
  it('コピーの上書きは overwrite: true のときだけ。置き換えた元のファイルはごみ箱に残り、undo で戻る', async () => {
    const r = await applyPlan(root, [{ op: 'copy', from: 'a.txt', to: 'b.txt', overwrite: true }], { dryRun: false });
    expect(await readFile(join(root, 'b.txt'), 'utf8')).toBe('a.txt');
    expect(await readFile(join(root, r.journal[0]!.replacedTo!), 'utf8')).toBe('b.txt');
    await undo(root, r.journal);
    expect(await readFile(join(root, 'b.txt'), 'utf8')).toBe('b.txt');
  });
  it('preserveTimes: コピー元の更新日時を引き継ぐ（指定しなければコピーした時刻になる）', async () => {
    const t = new Date('2020-02-02T02:02:02Z');
    await utimes(join(root, 'a.txt'), t, t);
    await applyPlan(root, [{ op: 'copy', from: 'a.txt', to: 'kept.txt', preserveTimes: true }, { op: 'copy', from: 'a.txt', to: 'fresh.txt' }], { dryRun: false });
    expect((await stat(join(root, 'kept.txt'))).mtime.getTime()).toBe(t.getTime());
    expect((await stat(join(root, 'fresh.txt'))).mtime.getTime()).toBeGreaterThan(t.getTime());
  });
  it('permanentDelete を明示したときだけ完全に削除する（取り消せない）', async () => {
    const r = await applyPlan(root, [{ op: 'delete', from: 'a.txt' }], { dryRun: false, permanentDelete: true });
    expect(existsSync(join(root, 'a.txt'))).toBe(false);
    expect(existsSync(join(root, '.fsplan-trash'))).toBe(false);
    expect((await undo(root, r.journal)).failed[0]!.error).toMatch(/戻せません/);
    // フォルダも削除できる
    await applyPlan(root, [{ op: 'delete', from: 'dir' }], { dryRun: false });
    expect(existsSync(join(root, 'dir'))).toBe(false);
    expect(existsSync(join(root, '.fsplan-trash'))).toBe(true);
  });
  it('フォルダごとの移動も、中身ごと動いて戻せる', async () => {
    const r = await applyPlan(root, [{ op: 'move', from: 'dir', to: 'moved/dir' }], { dryRun: false });
    expect(await readFile(join(root, 'moved/dir/c.txt'), 'utf8')).toBe('dir/c.txt');
    await undo(root, r.journal);
    expect(await userTree()).toContain('dir/c.txt');
    expect(existsSync(join(root, 'moved'))).toBe(false);
  });
  it('日記ファイル: 1 件ごとに追記され、読み込んで取り消せる（別のプロセスからでも）', async () => {
    const journalPath = join(outside, 'j.jsonl');
    await applyPlan(root, plan, { dryRun: false, journalPath });
    const entries = await readJournal(journalPath);
    expect(entries.map((e) => e.op.op)).toEqual(['mkdir', 'move', 'copy', 'delete']);
    expect((await undo(root, entries)).undone).toBe(4);
    expect(await readFile(join(root, 'a.txt'), 'utf8')).toBe('a.txt');
  });
  it('検査のあとで状態が変わったら、その場で止まり、ここまでの日記で取り消せる', async () => {
    const ops: FsOp[] = [{ op: 'move', from: 'a.txt', to: 'x/a.txt' }, { op: 'move', from: 'b.txt', to: 'x/b.txt' }, { op: 'move', from: 'dir/c.txt', to: 'x/c.txt' }];
    const r = await applyPlan(root, ops, { dryRun: false, onProgress: (done) => { if (done === 1) writeFileSync(join(root, 'x/b.txt'), 'someone else'); } });
    expect(r.failed).toMatchObject({ index: 1, error: expect.stringContaining('すでにあります') });
    expect(r.journal).toHaveLength(1);
    expect(await readFile(join(root, 'x/b.txt'), 'utf8')).toBe('someone else'); // 上書きしていない
    await undo(root, r.journal);
    expect(await readFile(join(root, 'a.txt'), 'utf8')).toBe('a.txt');
    // 元が消えた場合
    const r2 = await applyPlan(root, [{ op: 'move', from: 'a.txt', to: 'y/a.txt' }, { op: 'move', from: 'dir/c.txt', to: 'y/c.txt' }], { dryRun: false, onProgress: () => rmSync(join(root, 'dir/c.txt')) });
    expect(r2.failed).toMatchObject({ index: 1, error: expect.stringContaining('なくなりました') });
  });
  it('undo: 元の場所に別のものがあれば上書きせず failed に入れ、ほかは戻して続ける', async () => {
    const r = await applyPlan(root, [{ op: 'move', from: 'a.txt', to: 'x/a.txt' }, { op: 'move', from: 'b.txt', to: 'x/b.txt' }], { dryRun: false });
    await writeFile(join(root, 'a.txt'), 'new file at the old place');
    const u = await undo(root, r.journal);
    expect(u.undone).toBe(1);
    expect(u.failed).toEqual([{ index: 0, error: expect.stringContaining('すでに何かあります') }]);
    expect(await readFile(join(root, 'a.txt'), 'utf8')).toBe('new file at the old place');
    expect(await readFile(join(root, 'x/a.txt'), 'utf8')).toBe('a.txt'); // 失われない
  });
  it('undo は日記が改ざんされていても、起点の外には触れない', async () => {
    await writeFile(join(outside, 'victim.txt'), 'v');
    const evil = [{ at: '', op: { op: 'move' as const, from: '../x', to: join(outside, 'victim.txt') } }, { at: '', op: { op: 'delete' as const, from: 'a.txt' }, trashed: '../../etc/passwd' }, { at: '', op: { op: 'copy' as const, from: 'a.txt', to: '../victim.txt' } }];
    const u = await undo(root, evil);
    expect(u.undone).toBe(0);
    expect(u.failed).toHaveLength(3);
    expect(await readFile(join(outside, 'victim.txt'), 'utf8')).toBe('v');
  });
  it('コピー元に sourceRoots の絶対パスを使える（起点の外から取り込む）', async () => {
    await writeFile(join(outside, 'in.txt'), 'from outside');
    const r = await applyPlan(root, [{ op: 'copy', from: join(outside, 'in.txt'), to: 'imported/in.txt' }], { dryRun: false, sourceRoots: [outside] });
    expect(await readFile(join(root, 'imported/in.txt'), 'utf8')).toBe('from outside');
    await undo(root, r.journal);
    expect(existsSync(join(root, 'imported'))).toBe(false);
    expect(existsSync(join(outside, 'in.txt'))).toBe(true); // コピー元は触らない
  });
  it('中断（AbortSignal）: 次の操作の前で止まる', async () => {
    const ac = new AbortController();
    const r = await applyPlan(root, [{ op: 'move', from: 'a.txt', to: 'x/a.txt' }, { op: 'move', from: 'b.txt', to: 'x/b.txt' }], { dryRun: false, signal: ac.signal, onProgress: () => ac.abort() });
    expect(r.failed).toEqual({ index: 1, error: '中断されました' });
    expect(r.journal).toHaveLength(1);
  });
  it('ごみ箱の場所を変えられる。日本語のファイル名・空白・記号も扱える', async () => {
    await put('名前 with (空白) & 記号.txt', 'x');
    const r = await applyPlan(root, [{ op: 'delete', from: '名前 with (空白) & 記号.txt' }], { dryRun: false, trashDir: '.捨てる' });
    expect(r.journal[0]!.trashed!.startsWith('.捨てる/')).toBe(true);
    expect(await readFile(join(root, r.journal[0]!.trashed!), 'utf8')).toBe('x');
    await undo(root, r.journal);
    expect(existsSync(join(root, '名前 with (空白) & 記号.txt'))).toBe(true);
  });
  it('大量の操作でも検査は一定の時間で終わる', async () => {
    const ops: FsOp[] = Array.from({ length: 2000 }, (_, i) => ({ op: 'mkdir', to: `bulk/d${i}` }));
    const t = Date.now();
    expect(await checkPlan(root, ops)).toEqual([]);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});
