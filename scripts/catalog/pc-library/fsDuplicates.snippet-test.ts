import { link, mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fileHash, findDuplicates, planDedupe, sameContent } from './fsDuplicates';
import { applyPlan, undo } from './fsPlan';
import { scanAll } from './fsScan';

let root = '';
const put = async (rel: string, content: string | Buffer, mtime?: Date) => {
  await mkdir(join(root, rel, '..'), { recursive: true });
  await writeFile(join(root, rel), content);
  if (mtime) await utimes(join(root, rel), mtime, mtime);
};
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'fsdup-'));
});
afterEach(() => rm(root, { recursive: true, force: true }));
const find = async (options = {}) => findDuplicates(await scanAll(root, { exclude: ['.fsplan-trash'] }), options); // ごみ箱（applyPlan が削除の退避先にするフォルダ）は走査から除く
const names = (g: { files: { path: string }[] }[]) => g.map((x) => x.files.map((f) => f.path));

describe('findDuplicates', () => {
  it('中身が同じファイルをグループにする（名前・場所が違っても）。サイズだけ同じで中身が違うものは入らない', async () => {
    await put('a.txt', 'same content');
    await put('sub/copy of a.txt', 'same content');
    await put('日本語/資料.txt', 'same content');
    await put('b.txt', 'other content'); // 同じ長さ（12 文字）で中身が違う
    await put('c.txt', 'unique');
    expect(names(await find())).toEqual([['a.txt', 'sub/copy of a.txt', '日本語/資料.txt']]);
  });
  it('先頭と末尾が同じで途中だけが違う大きなファイルは、全体のハッシュで見分ける', async () => {
    const a = Buffer.alloc(300_000, 7);
    const b = Buffer.from(a);
    b[150_000] = 8; // 真ん中の 1 バイトだけ違う
    await put('big1.bin', a);
    await put('big2.bin', b);
    await put('big3.bin', a);
    expect(names(await find({ quickBytes: 1000 }))).toEqual([['big1.bin', 'big3.bin']]);
  });
  it('空のファイルは対象外。minSize で小さいものを除ける', async () => {
    await put('e1', '');
    await put('e2', '');
    await put('s1', 'tiny');
    await put('s2', 'tiny');
    expect(names(await find())).toEqual([['s1', 's2']]);
    expect(await find({ minSize: 100 })).toEqual([]);
  });
  it('ハードリンク（同じ実体）は重複としない', async () => {
    await put('orig.txt', 'hardlinked');
    await link(join(root, 'orig.txt'), join(root, 'link.txt'));
    expect(await find()).toEqual([]);
    await put('real-copy.txt', 'hardlinked');
    expect(names(await find())).toHaveLength(1);
    expect((await find())[0]!.files).toHaveLength(2); // orig と link は 1 つに数える
  });
  it('グループは、無駄になっている容量の大きい順。ハッシュは SHA-256', async () => {
    await put('s/a', 'x'.repeat(10));
    await put('s/b', 'x'.repeat(10));
    await put('l/a', 'y'.repeat(1000));
    await put('l/b', 'y'.repeat(1000));
    await put('l/c', 'y'.repeat(1000));
    const g = await find();
    expect(g.map((x) => x.size)).toEqual([1000, 10]);
    expect(g[0]!.hash).toBe(await fileHash(join(root, 'l/a')));
    expect(g[0]!.hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('走査のあとで変更・削除されたファイルは外す', async () => {
    await put('a', 'dup');
    await put('b', 'dup');
    await put('c', 'dup');
    const entries = await scanAll(root);
    await writeFile(join(root, 'b'), 'dup but changed later and longer');
    await rm(join(root, 'c'));
    const skipped: string[] = [];
    const g = await findDuplicates(entries, { onSkip: (e, why) => skipped.push(`${e.path}:${why}`) });
    expect(g).toEqual([]);
    expect(skipped.sort()).toEqual(['b:走査のあとで変更されました', 'c:走査のあとで消えました']);
  });
  it('verify: 1 バイトずつ比べる（同じものは残る）', async () => {
    await put('a', 'verify me');
    await put('b', 'verify me');
    expect(names(await find({ verify: true }))).toEqual([['a', 'b']]);
    expect(await sameContent(join(root, 'a'), join(root, 'b'))).toBe(true);
    await put('c', 'verify mE');
    expect(await sameContent(join(root, 'a'), join(root, 'c'))).toBe(false);
    expect(await sameContent(join(root, 'a'), join(root, 'a'))).toBe(true);
    await put('d', 'short');
    expect(await sameContent(join(root, 'a'), join(root, 'd'))).toBe(false);
  });
  it('進み具合の通知と中断', async () => {
    for (const n of ['a', 'b']) await put(n, 'dup');
    const stages: string[] = [];
    await find({ onProgress: (i: { stage: string }) => stages.push(i.stage) });
    expect(stages).toEqual(['size', 'full']);
    const ac = new AbortController();
    ac.abort();
    await expect(find({ signal: ac.signal })).rejects.toThrow(/中断/);
  });
  it('ディレクトリ・シンボリックリンクは対象外（ファイルだけ）', async () => {
    await put('a', 'dup');
    await mkdir(join(root, 'd'));
    expect(await findDuplicates(await scanAll(root, { types: ['file', 'dir', 'symlink'] }))).toEqual([]);
  });
});

describe('planDedupe（整理の計画）', () => {
  const day = (n: number) => new Date(Date.UTC(2020, 0, n));
  beforeEach(async () => {
    await put('original/photo.jpg', 'PHOTO', day(5));
    await put('backup/photo.jpg', 'PHOTO', day(1));
    await put('tmp/photo (1).jpg', 'PHOTO', day(9));
    await put('x', 'XX', day(1));
    await put('y', 'XX', day(1));
  });
  it('各グループで必ず 1 つ残し、残りを削除（ごみ箱へ）する計画にする', async () => {
    const plan = planDedupe(await find(), { keep: 'oldest' });
    expect(plan.kept.map((k) => k.keep.path)).toEqual(['backup/photo.jpg', 'x']); // 同じ日時なら、パスの昇順で決まる
    expect(plan.ops).toEqual([{ op: 'delete', from: 'original/photo.jpg' }, { op: 'delete', from: 'tmp/photo (1).jpg' }, { op: 'delete', from: 'y' }]);
    expect(plan.savedBytes).toBe(5 * 2 + 2);
    for (const k of plan.kept) expect(k.removed.length).toBeGreaterThan(0);
  });
  it('残す基準: 新しい・パスの短い・長い・先頭・優先フォルダ（そのあとの基準）', async () => {
    const g = await find();
    const keep = (rule: Parameters<typeof planDedupe>[1]['keep']) => planDedupe(g, { keep: rule }).kept[0]!.keep.path;
    expect(keep('newest')).toBe('tmp/photo (1).jpg');
    expect(keep('shortestPath')).toBe('backup/photo.jpg');
    expect(keep('longestPath')).toBe('original/photo.jpg');
    expect(keep('first')).toBe('backup/photo.jpg');
    expect(keep({ preferUnder: ['original'] })).toBe('original/photo.jpg');
    expect(keep({ preferUnder: ['original/', 'tmp'], then: 'newest' })).toBe('tmp/photo (1).jpg');
    expect(keep({ preferUnder: ['nowhere'], then: 'oldest' })).toBe('backup/photo.jpg'); // 優先フォルダになければ、そのあとの基準
    expect(keep({ preferUnder: ['orig'] })).toBe('backup/photo.jpg'); // フォルダ名の一部には一致しない
  });
  it('別のフォルダへ移す計画（元のパスを残す）。moveTo が必要', async () => {
    const plan = planDedupe(await find(), { keep: 'oldest', action: 'move', moveTo: '重複/' });
    expect(plan.ops[0]).toEqual({ op: 'move', from: 'original/photo.jpg', to: '重複/original/photo.jpg' });
    expect(() => planDedupe([], { keep: 'oldest', action: 'move' })).toThrow(/moveTo/);
  });
  it('実際に実行 → 取り消し（削除はごみ箱へ移るだけ）。残ったものは必ず中身が同じ', async () => {
    const plan = planDedupe(await find(), { keep: { preferUnder: ['original'], then: 'oldest' } });
    const r = await applyPlan(root, plan.ops, { dryRun: false });
    expect(r.failed).toBeUndefined();
    expect(existsSync(join(root, 'original/photo.jpg'))).toBe(true);
    expect(existsSync(join(root, 'backup/photo.jpg'))).toBe(false);
    expect(await find()).toEqual([]); // もう重複はない
    await undo(root, r.journal);
    expect(existsSync(join(root, 'backup/photo.jpg'))).toBe(true);
    expect(existsSync(join(root, 'tmp/photo (1).jpg'))).toBe(true);
  });
  it('1 つしかないグループ・空の入力は何もしない', () => {
    expect(planDedupe([], { keep: 'oldest' })).toEqual({ ops: [], kept: [], savedBytes: 0 });
    expect(planDedupe([{ size: 1, hash: 'h', files: [] }], { keep: 'oldest' }).ops).toEqual([]);
  });
});
