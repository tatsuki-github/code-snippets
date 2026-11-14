import { mkdir, mkdtemp, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fileHash } from './fsDuplicates';
import { applyPlan, undo } from './fsPlan';
import { scanAll, type ScanEntry } from './fsScan';
import { changedByHash, diffTrees, planSync } from './fsSync';

const entry = (path: string, size: number, mtimeMs: number): ScanEntry => ({ path, abs: `/x/${path}`, size, mtimeMs, type: 'file', dev: 1, ino: 1 });

describe('diffTrees（計算だけ）', () => {
  const t = 1_700_000_000_000;
  it('追加・変更・先にだけ・同じ に分ける（並びはパスの昇順）', () => {
    const src = [entry('b', 1, t), entry('a', 1, t), entry('c', 5, t), entry('same', 3, t), entry('dir/new', 1, t)];
    const dst = [entry('a', 1, t), entry('c', 6, t), entry('same', 3, t), entry('zz-extra', 1, t), entry('old/x', 1, t)];
    const d = diffTrees(src, dst);
    expect(d.added.map((e) => e.path)).toEqual(['b', 'dir/new']);
    expect(d.changed.map((c) => c.src.path)).toEqual(['c']);
    expect(d.removed.map((e) => e.path)).toEqual(['old/x', 'zz-extra']);
    expect(d.same).toBe(2);
  });
  it('更新日時: 誤差（既定 2 秒）までは同じ。それを超えたら変更。compare: size なら更新日時を見ない', () => {
    const a = entry('f', 10, t);
    expect(diffTrees([a], [entry('f', 10, t + 2000)]).same).toBe(1);
    expect(diffTrees([a], [entry('f', 10, t - 2000)]).same).toBe(1);
    expect(diffTrees([a], [entry('f', 10, t + 2001)]).changed).toHaveLength(1);
    expect(diffTrees([a], [entry('f', 10, t + 9999)], { compare: 'size' }).same).toBe(1);
    expect(diffTrees([a], [entry('f', 11, t)], { compare: 'size' }).changed).toHaveLength(1);
    expect(diffTrees([a], [entry('f', 10, t + 5000)], { mtimeToleranceMs: 10_000 }).same).toBe(1);
  });
  it('大文字小文字・NFD（Mac）を区別しない比較ができる', () => {
    expect(diffTrees([entry('Photo.JPG', 1, t)], [entry('photo.jpg', 1, t)]).added).toHaveLength(1);
    const ci = diffTrees([entry('Photo.JPG', 1, t)], [entry('photo.jpg', 1, t)], { caseInsensitive: true });
    expect([ci.added.length, ci.removed.length, ci.same]).toEqual([0, 0, 1]);
    expect(diffTrees([entry('ガ.txt', 1, t)], [entry('ガ.txt', 1, t)]).same).toBe(1); // NFC にそろえる
  });
  it('ファイル以外（フォルダ・リンク）は比べない。空の入力', () => {
    const dir = { ...entry('d', 0, t), type: 'dir' as const };
    expect(diffTrees([dir], [])).toEqual({ added: [], changed: [], removed: [], same: 0 });
    expect(diffTrees([], [])).toEqual({ added: [], changed: [], removed: [], same: 0 });
  });
  it('入力を変更しない', () => {
    const src = [entry('b', 1, t), entry('a', 1, t)];
    const copy = JSON.stringify(src);
    diffTrees(src, []);
    expect(JSON.stringify(src)).toBe(copy);
  });
});

describe('planSync（計画）', () => {
  const t = 1_700_000_000_000;
  const diff = diffTrees([entry('new/a.txt', 10, t), entry('upd.txt', 20, t)], [entry('upd.txt', 99, t), entry('extra.txt', 5, t)]);
  it('update: 追加と更新だけ（先にだけあるものは触らない）。更新は上書き。コピーは更新日時を引き継ぐ', () => {
    const p = planSync(diff, { mode: 'update', srcRoot: '/src/' });
    expect(p.ops).toEqual([{ op: 'copy', from: '/src/new/a.txt', to: 'new/a.txt', preserveTimes: true }, { op: 'copy', from: '/src/upd.txt', to: 'upd.txt', overwrite: true, preserveTimes: true }]);
    expect(p.counts).toEqual({ copy: 1, update: 1, delete: 0 });
    expect(p.bytes).toBe(30);
  });
  it('mirror: 先にだけあるものも削除（ごみ箱へ）', () => {
    const p = planSync(diff, { mode: 'mirror', srcRoot: '/src' });
    expect(p.ops.at(-1)).toEqual({ op: 'delete', from: 'extra.txt' });
    expect(p.counts).toEqual({ copy: 1, update: 1, delete: 1 });
  });
  it('差分がなければ何もしない', () => {
    expect(planSync({ added: [], changed: [], removed: [], same: 3 }, { mode: 'mirror', srcRoot: '/s' })).toEqual({ ops: [], counts: { copy: 0, update: 0, delete: 0 }, bytes: 0 });
  });
});

describe('実ファイルでの同期（fsPlan と組み合わせ）', () => {
  let src = '';
  let dst = '';
  const put = async (root: string, rel: string, content: string, mtime?: Date) => {
    await mkdir(join(root, rel, '..'), { recursive: true });
    await writeFile(join(root, rel), content);
    if (mtime) await utimes(join(root, rel), mtime, mtime);
  };
  const scan = (root: string) => scanAll(root, { exclude: ['.fsplan-trash'] });
  const day = (n: number) => new Date(Date.UTC(2024, 0, n));
  beforeEach(async () => {
    src = await mkdtemp(join(tmpdir(), 'fssync-src-'));
    dst = await mkdtemp(join(tmpdir(), 'fssync-dst-'));
    await put(src, 'same.txt', 'same', day(1));
    await put(dst, 'same.txt', 'same', day(1));
    await put(src, 'changed.txt', 'NEW CONTENT', day(5));
    await put(dst, 'changed.txt', 'old', day(2));
    await put(src, '日本語/新規.txt', 'added', day(3));
    await put(dst, 'only-dst.txt', 'extra', day(4));
  });
  afterEach(async () => {
    await rm(src, { recursive: true, force: true });
    await rm(dst, { recursive: true, force: true });
  });
  it('update: 追加・更新ができ、コピー先にだけあるものは残る。そのあとの差分は空（更新日時を引き継ぐため）', async () => {
    const plan = planSync(diffTrees(await scan(src), await scan(dst)), { mode: 'update', srcRoot: src });
    expect(plan.counts).toEqual({ copy: 1, update: 1, delete: 0 });
    const r = await applyPlan(dst, plan.ops, { sourceRoots: [src], dryRun: false });
    expect(r.failed).toBeUndefined();
    expect(await readFile(join(dst, 'changed.txt'), 'utf8')).toBe('NEW CONTENT');
    expect(await readFile(join(dst, '日本語/新規.txt'), 'utf8')).toBe('added');
    expect(existsSync(join(dst, 'only-dst.txt'))).toBe(true);
    const after = diffTrees(await scan(src), await scan(dst));
    expect([after.added.length, after.changed.length, after.removed.map((e) => e.path)]).toEqual([0, 0, ['only-dst.txt']]);
    expect((await stat(join(dst, 'changed.txt'))).mtime.getTime()).toBe(day(5).getTime());
    // 2 回目の同期は何もしない（冪等）
    expect(planSync(after, { mode: 'update', srcRoot: src }).ops).toEqual([]);
  });
  it('mirror: 先にだけあるものはごみ箱へ。取り消すと、更新前の内容・消したファイル・追加したファイルがすべて元に戻る', async () => {
    const plan = planSync(diffTrees(await scan(src), await scan(dst)), { mode: 'mirror', srcRoot: src });
    const r = await applyPlan(dst, plan.ops, { sourceRoots: [src], dryRun: false });
    expect(existsSync(join(dst, 'only-dst.txt'))).toBe(false);
    const after = diffTrees(await scan(src), await scan(dst));
    expect([after.added, after.changed, after.removed].map((x) => x.length)).toEqual([0, 0, 0]);
    expect((await undo(dst, r.journal)).failed).toEqual([]);
    expect(await readFile(join(dst, 'changed.txt'), 'utf8')).toBe('old');
    expect(await readFile(join(dst, 'only-dst.txt'), 'utf8')).toBe('extra');
    expect(existsSync(join(dst, '日本語'))).toBe(false);
  });
  it('dry-run（既定）では何も変わらない', async () => {
    const before = JSON.stringify((await scan(dst)).map((e) => [e.path, e.size]));
    const r = await applyPlan(dst, planSync(diffTrees(await scan(src), await scan(dst)), { mode: 'mirror', srcRoot: src }).ops, { sourceRoots: [src] });
    expect(r.dryRun).toBe(true);
    expect(JSON.stringify((await scan(dst)).map((e) => [e.path, e.size]))).toBe(before);
  });
  it('sourceRoots を渡さなければ、起点の外からコピーしない', async () => {
    const plan = planSync(diffTrees(await scan(src), await scan(dst)), { mode: 'update', srcRoot: src });
    await expect(applyPlan(dst, plan.ops, { dryRun: false })).rejects.toThrow(/sourceRoots/);
    expect(await readFile(join(dst, 'changed.txt'), 'utf8')).toBe('old');
  });
  it('コピー元のシンボリックリンクは同期しない（走査が含めない）', async () => {
    await symlink('/etc/hostname', join(src, 'link'));
    expect((await scan(src)).some((e) => e.path === 'link')).toBe(false);
  });
  it('changedByHash: 更新日時だけが違う（中身は同じ）ものは「変更なし」にする', async () => {
    await put(src, 'touched.txt', 'identical', day(9));
    await put(dst, 'touched.txt', 'identical', day(1));
    const diff = diffTrees(await scan(src), await scan(dst));
    expect(diff.changed.map((c) => c.src.path)).toContain('touched.txt');
    const refined = await changedByHash(diff, fileHash);
    expect(refined.changed.map((c) => c.src.path)).toEqual(['changed.txt']);
    expect(refined.same).toBe(diff.same + 1);
  });
});
