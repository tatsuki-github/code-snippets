import { appendFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_IGNORE, Settler, watchFolder, type ReadyFile, type WatchOptions } from './fsWatch';

describe('Settler（時計とファイルの状態を外から渡す）', () => {
  const st = (size: number, mtimeMs = 1) => ({ size, mtimeMs });
  it('変化が stableMs の間なくなったら ready。最初の確認では基準を記録するだけ', () => {
    const s = new Settler(1000);
    s.touch('a');
    const sig = st(10);
    expect(s.check(0, () => sig)).toEqual({ ready: [], dropped: [] }); // 基準を記録
    expect(s.check(999, () => sig).ready).toEqual([]);
    expect(s.check(1000, () => sig).ready).toEqual([{ path: 'a', sig }]);
    expect(s.size).toBe(0);
    expect(s.check(5000, () => sig).ready).toEqual([]); // 通知したら追跡をやめる
  });
  it('サイズか更新日時が変われば、安定の判定をやり直す（書き込み中は ready にならない）', () => {
    const s = new Settler(1000);
    s.touch('a');
    let size = 1;
    for (let t = 0; t <= 5000; t += 400) {
      size++; // ずっと増え続ける
      expect(s.check(t, () => st(size)).ready).toEqual([]);
    }
    expect(s.check(5400, () => st(size)).ready).toEqual([]);
    expect(s.check(6400, () => st(size)).ready).toHaveLength(1);
    // 更新日時だけが変わる（同じサイズで上書き）
    s.touch('b');
    s.check(0, () => st(5, 1));
    expect(s.check(900, () => st(5, 2)).ready).toEqual([]);
    expect(s.check(1800, () => st(5, 2)).ready).toEqual([]);
    expect(s.check(1900, () => st(5, 2)).ready).toHaveLength(1);
  });
  it('イベントが来たら、安定の判定をやり直す。消えたファイル・フォルダは dropped', () => {
    const s = new Settler(1000);
    s.touch('a');
    s.check(0, () => st(1));
    s.check(900, () => st(1));
    s.touch('a'); // 追加のイベント
    s.check(950, () => st(1)); // 基準を取り直す
    expect(s.check(1900, () => st(1)).ready).toEqual([]);
    expect(s.check(1950, () => st(1)).ready).toHaveLength(1);
    s.touch('gone');
    expect(s.check(0, () => null)).toEqual({ ready: [], dropped: ['gone'] });
    expect(s.size).toBe(0);
  });
  it('maxPending を超えた分は数えて捨てる。複数のファイルは独立に判定される', () => {
    const s = new Settler(100, 2);
    for (const p of ['a', 'b', 'c', 'd']) s.touch(p);
    expect([s.size, s.overflow]).toEqual([2, 2]);
    s.touch('a'); // すでに追跡中のものは数えない
    expect(s.overflow).toBe(2);
    s.check(0, () => st(1));
    expect(s.check(100, (p) => (p === 'a' ? st(1) : st(2))).ready.map((r) => r.path)).toEqual(['a']);
    expect(s.paths()).toEqual(['b']);
  });
});

describe('watchFolder（実際のフォルダ）', { timeout: 40_000 }, () => {
  let dir = '';
  const closers: (() => Promise<void>)[] = [];
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'fswatch-'));
  });
  afterEach(async () => {
    for (const c of closers.splice(0)) await c();
    await rm(dir, { recursive: true, force: true });
  });
  const FAST: WatchOptions = { stableMs: 150, pollMs: 30, debounceMs: 40 };
  const start = (opts: WatchOptions = {}, handler?: (f: ReadyFile[]) => void | Promise<void>) => {
    const batches: ReadyFile[][] = [];
    const errors: Error[] = [];
    const w = watchFolder(dir, async (f) => { batches.push(f); await handler?.(f); }, { ...FAST, onError: (e) => errors.push(e), ...opts });
    closers.push(() => w.close());
    return { w, batches, errors, paths: () => batches.flat().map((f) => f.path) };
  };
  const until = async (cond: () => boolean, ms = 25_000) => {
    for (let t = 0; t < ms && !cond(); t += 20) await new Promise((r) => setTimeout(r, 20));
    expect(cond()).toBe(true);
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('新しいファイルを、書き込みが終わってから 1 回だけ通知する（サイズ・パスつき）', async () => {
    const m = start();
    await writeFile(join(dir, 'a.csv'), 'hello');
    await until(() => m.paths().length > 0);
    await sleep(400);
    expect(m.batches.flat()).toEqual([{ path: 'a.csv', abs: join(dir, 'a.csv'), size: 5, mtimeMs: expect.any(Number) }]);
  });
  it('少しずつ書き込まれるファイル（コピー中・ダウンロード中）は、終わるまで通知されず、最終的なサイズで 1 回だけ通知される', async () => {
    const m = start({ stableMs: 250 });
    await writeFile(join(dir, 'big.bin'), 'x');
    for (let i = 0; i < 10; i++) {
      await sleep(60);
      await appendFile(join(dir, 'big.bin'), 'x'); // 600ms の間、書き続ける
      expect(m.paths(), `書き込み中 #${i}`).toEqual([]);
    }
    await until(() => m.paths().length > 0);
    await sleep(500);
    expect(m.batches.flat().map((f) => [f.path, f.size])).toEqual([['big.bin', 11]]);
  });
  it('一時ファイル（.tmp・.part・~$・.DS_Store）は無視し、ダウンロードの完了（.part → 本来の名前）は通知する', async () => {
    const m = start();
    await writeFile(join(dir, 'a.tmp'), '1');
    await writeFile(join(dir, '~$doc.docx'), '1');
    await writeFile(join(dir, '.DS_Store'), '1');
    await writeFile(join(dir, 'movie.mp4.part'), 'downloading');
    await sleep(500);
    expect(m.paths()).toEqual([]);
    await rename(join(dir, 'movie.mp4.part'), join(dir, 'movie.mp4'));
    await until(() => m.paths().length > 0);
    expect(m.paths()).toEqual(['movie.mp4']);
    expect(DEFAULT_IGNORE).toContain('*.crdownload');
  });
  it('サブフォルダ（あとから作られたものも）を監視する。recursive: false なら直下だけ', async () => {
    const m = start();
    await mkdir(join(dir, 'a'));
    await sleep(100);
    await mkdir(join(dir, 'a/b'));
    await sleep(100);
    await writeFile(join(dir, 'a/b/deep.txt'), 'x');
    await until(() => m.paths().includes('a/b/deep.txt'));
    const flat = start({ recursive: false });
    await writeFile(join(dir, 'a/b/other.txt'), 'x');
    await writeFile(join(dir, 'top.txt'), 'x');
    await until(() => flat.paths().includes('top.txt'));
    await sleep(400);
    expect(flat.paths()).toEqual(['top.txt']);
  });
  it('書き込みの途中で消されたファイルは通知しない', async () => {
    const m = start({ stableMs: 300 });
    await writeFile(join(dir, 'gone.txt'), 'x');
    await sleep(100);
    await rm(join(dir, 'gone.txt'));
    await sleep(700);
    expect(m.paths()).toEqual([]);
    await m.w.idle();
  });
  it('同時にできた複数のファイルは 1 回のまとめ（パスの昇順）で渡る', async () => {
    const m = start({ debounceMs: 1500 }); // 負荷で書き込みが遅れても、同じまとめに入る幅
    for (const n of ['c.txt', 'a.txt', 'b.txt']) await writeFile(join(dir, n), n);
    await until(() => m.paths().length === 3);
    expect(m.batches).toHaveLength(1);
    expect(m.paths()).toEqual(['a.txt', 'b.txt', 'c.txt']);
  });
  it('処理は 1 つずつ順番に呼ばれ、重ならない。処理が遅くても取りこぼさない', async () => {
    let active = 0;
    let maxActive = 0;
    const m = start({ debounceMs: 10 }, async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await sleep(250);
      active--;
    });
    await writeFile(join(dir, '1.txt'), '1');
    await sleep(300);
    await writeFile(join(dir, '2.txt'), '2');
    await sleep(300);
    await writeFile(join(dir, '3.txt'), '3');
    await until(() => m.paths().length === 3);
    await m.w.idle();
    expect(maxActive).toBe(1);
    expect(m.paths()).toEqual(['1.txt', '2.txt', '3.txt']);
  });
  it('処理が例外を投げても onError に渡して、監視は続く', async () => {
    let n = 0;
    const m = start({}, () => {
      if (++n === 1) throw new Error('handler failed');
    });
    await writeFile(join(dir, '1.txt'), '1');
    await until(() => m.errors.length === 1);
    expect(m.errors[0]!.message).toBe('handler failed');
    await writeFile(join(dir, '2.txt'), '2');
    await until(() => m.paths().includes('2.txt'));
  });
  it('すでにあるファイルを更新すると、もう一度通知される', async () => {
    await writeFile(join(dir, 'doc.txt'), 'v1');
    const m = start();
    await sleep(100);
    await writeFile(join(dir, 'doc.txt'), 'version 2');
    await until(() => m.paths().length === 1);
    await sleep(400);
    expect(m.batches.flat().map((f) => [f.path, f.size])).toEqual([['doc.txt', 9]]);
    await appendFile(join(dir, 'doc.txt'), '!');
    await until(() => m.paths().length === 2);
  });
  it('initialScan: 起動前からあるファイルも通知する（無視するものは除く）。include で絞れる', async () => {
    await mkdir(join(dir, 'sub'));
    await writeFile(join(dir, 'old.csv'), 'x');
    await writeFile(join(dir, 'sub/old2.csv'), 'x');
    await writeFile(join(dir, 'skip.tmp'), 'x');
    await writeFile(join(dir, 'other.txt'), 'x');
    const m = start({ initialScan: true, include: ['*.csv'] });
    await until(() => m.paths().length === 2);
    await sleep(300);
    expect(m.paths()).toEqual(['old.csv', 'sub/old2.csv']);
    const none = start();
    await sleep(500);
    expect(none.paths()).toEqual([]); // initialScan なしなら、既存のファイルは通知しない
  });
  it('close(): 実行中の処理が終わるのを待ち、そのあとのイベントは通知しない。何度呼んでもよい', async () => {
    let finished = false;
    const m = start({}, async () => {
      await sleep(300);
      finished = true;
    });
    await writeFile(join(dir, '1.txt'), '1');
    await until(() => m.batches.length === 1);
    await m.w.close();
    expect(finished).toBe(true);
    await writeFile(join(dir, '2.txt'), '2');
    await sleep(500);
    expect(m.paths()).toEqual(['1.txt']);
    await m.w.close();
  });
  it('存在しないフォルダは、わかりやすい例外。追跡が上限を超えたら onError で知らせる', async () => {
    expect(() => watchFolder(join(dir, 'nothing'), () => {})).toThrow(/監視できません/);
    const m = start({ maxPending: 3, stableMs: 600 });
    for (let i = 0; i < 8; i++) await writeFile(join(dir, `f${i}.txt`), 'x');
    await until(() => m.errors.some((e) => /取りこぼし/.test(e.message)));
  });
});
