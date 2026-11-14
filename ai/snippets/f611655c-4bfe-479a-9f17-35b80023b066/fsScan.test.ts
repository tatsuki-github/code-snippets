import { mkdir, mkdtemp, rm, symlink, utimes, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { extensionOf, globMatcher, humanSize, isInside, pathMatcher, scan, scanAll, ScanError, summarize } from './fsScan';

let root = '';
const put = async (rel: string, content: string | number, mtime?: Date) => {
  const p = join(root, rel);
  await mkdir(join(p, '..'), { recursive: true });
  await writeFile(p, typeof content === 'number' ? Buffer.alloc(content, 1) : content);
  if (mtime) await utimes(p, mtime, mtime);
};
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'fsscan-'));
  await put('a.txt', 'a');
  await put('b.JPG', 100);
  await put('docs/readme.md', 'r', new Date('2020-01-01'));
  await put('docs/deep/x.txt', 'x'.repeat(50), new Date('2024-06-01'));
  await put('node_modules/pkg/index.js', 'm');
  await put('日本語/資料 1.pdf', 10);
  await put('.hidden/y.txt', 'y');
  await mkdir(join(root, 'empty'), { recursive: true });
});
afterAll(() => rm(root, { recursive: true, force: true }));
const paths = (xs: { path: string }[]) => xs.map((x) => x.path);

describe('globMatcher', () => {
  const m = (glob: string, text: string, ic = false) => globMatcher(glob, ic)(text);
  it('* ** ? [] {} の意味', () => {
    expect(m('*.txt', 'a.txt')).toBe(true);
    expect(m('*.txt', 'dir/a.txt')).toBe(false); // * は / をまたがない
    expect(m('**/*.txt', 'a.txt')).toBe(true); // ** / は 0 個以上のフォルダ
    expect(m('**/*.txt', 'a/b/c.txt')).toBe(true);
    expect(m('docs/**', 'docs/a/b')).toBe(true);
    expect(m('a?.txt', 'ab.txt')).toBe(true);
    expect(m('a?.txt', 'a/.txt')).toBe(false);
    expect(m('[abc].txt', 'b.txt')).toBe(true);
    expect(m('[!abc].txt', 'b.txt')).toBe(false);
    expect(m('*.{jpg,png}', 'x.png')).toBe(true);
    expect(m('*.{jpg,png}', 'x.gif')).toBe(false);
    expect(m('a+b(1).txt', 'a+b(1).txt')).toBe(true); // 正規表現の記号は文字として扱う
    expect(m('a.txt', 'aXtxt')).toBe(false);
    expect(m('*.JPG', 'x.jpg', true)).toBe(true);
    expect(m('*.JPG', 'x.jpg')).toBe(false);
  });
  it('不正な glob は例外', () => {
    for (const bad of ['', '[abc', '{a,b', 'a\0b', 'x'.repeat(501)]) expect(() => globMatcher(bad), bad).toThrow(ScanError);
  });
  it('正規表現の暴走（ReDoS）にならない: * が続く・多い glob でも一瞬で終わる', () => {
    const t = Date.now();
    expect(m('*'.repeat(30) + 'a', 'b'.repeat(4000))).toBe(false);
    expect(m('*a'.repeat(40) + 'b', 'a'.repeat(4000))).toBe(false);
    expect(m('**/'.repeat(10) + 'x', 'a/'.repeat(1000) + 'y')).toBe(false);
    expect(m('*a*a*a*a*a*a*a*a*b', 'a'.repeat(4000))).toBe(false);
    expect(m('*a*a*a*a*a*a*a*a*b', 'a'.repeat(4000) + 'b')).toBe(true);
    expect(Date.now() - t).toBeLessThan(3000);
    expect(m('*', 'x'.repeat(5000))).toBe(false); // 4096 文字を超える入力は一致なしにする
  });
  it('範囲・連続した * ・ ** の位置・{} の入れ子と展開の上限', () => {
    expect(m('[a-c]x', 'bx')).toBe(true);
    expect(m('[a-c]x', 'dx')).toBe(false);
    expect(m('[^a-c]x', 'dx')).toBe(true);
    expect(m('a**b', 'a/x/b')).toBe(true);
    expect(m('a***b', 'ab')).toBe(true);
    expect(m('**', 'any/thing')).toBe(true);
    expect(m('**/a/**/b', 'a/b')).toBe(true);
    expect(m('**/a/**/b', 'x/a/y/z/b')).toBe(true);
    expect(m('x/**/', 'x/')).toBe(true); // ** / は 0 個以上のフォルダ
    expect(m('x/**/', 'x/a/b/')).toBe(true);
    expect(m('x/**/y', 'x/y')).toBe(true);
    expect(m('x/**/y', 'x/a/y')).toBe(true);
    expect(m('x/**/y', 'xa/y')).toBe(false);
    expect(m('{a,b{1,2}}.txt', 'b2.txt')).toBe(true);
    expect(m('{a,b{1,2}}.txt', 'b3.txt')).toBe(false);
    expect(() => globMatcher('{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}')).toThrow(/多すぎ/);
    expect(m('日本語/*.pdf', '日本語/資料.pdf')).toBe(true);
  });
});

describe('scan', () => {
  it('既定はファイルだけで、相対パスの昇順・「/」区切り', async () => {
    const all = await scanAll(root);
    expect(paths(all)).toEqual(['.hidden/y.txt', 'a.txt', 'b.JPG', 'docs/deep/x.txt', 'docs/readme.md', 'node_modules/pkg/index.js', '日本語/資料 1.pdf']);
    expect(all.find((e) => e.path === 'b.JPG')).toMatchObject({ size: 100, type: 'file' });
    expect(all.every((e) => e.abs.startsWith(root) && e.ino > 0)).toBe(true);
    expect(paths(await scanAll(root))).toEqual(paths(await scanAll(root))); // 同じ入力なら同じ結果
  });
  it('include / exclude: ファイル名だけの glob はどの深さにも当たり、フォルダの除外は中に入らない', async () => {
    expect(paths(await scanAll(root, { include: ['*.txt'] }))).toEqual(['.hidden/y.txt', 'a.txt', 'docs/deep/x.txt']);
    expect(paths(await scanAll(root, { include: ['docs/**/*.txt'] }))).toEqual(['docs/deep/x.txt']);
    expect(paths(await scanAll(root, { exclude: ['node_modules', '.hidden'], include: ['*.txt', '*.js'] }))).toEqual(['a.txt', 'docs/deep/x.txt']);
    expect(paths(await scanAll(root, { include: ['*.jpg'], ignoreCase: true }))).toEqual(['b.JPG']);
    expect(paths(await scanAll(root, { include: ['*.jpg'] }))).toEqual([]);
    expect(paths(await scanAll(root, { include: ['*.{md,pdf}'] }))).toEqual(['docs/readme.md', '日本語/資料 1.pdf']);
  });
  it('深さ・種類・大きさ・更新日時', async () => {
    expect(paths(await scanAll(root, { maxDepth: 0 }))).toEqual(['a.txt', 'b.JPG']);
    expect(paths(await scanAll(root, { maxDepth: 1, include: ['*.txt'] }))).toEqual(['.hidden/y.txt', 'a.txt']);
    expect(paths(await scanAll(root, { types: ['dir'] }))).toEqual(['.hidden', 'docs', 'docs/deep', 'empty', 'node_modules', 'node_modules/pkg', '日本語']);
    expect(paths(await scanAll(root, { minSize: 50, maxSize: 100 }))).toEqual(['b.JPG', 'docs/deep/x.txt']);
    expect(paths(await scanAll(root, { modifiedBefore: new Date('2021-01-01'), include: ['docs/**'] }))).toEqual(['docs/readme.md']);
    expect(paths(await scanAll(root, { modifiedAfter: new Date('2024-01-01'), modifiedBefore: new Date('2025-01-01') }))).toEqual(['docs/deep/x.txt']);
  });
  it('シンボリックリンクはたどらない（一覧には出せる）。起点の外のファイルは出てこない', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'fsscan-out-'));
    await writeFile(join(outside, 'secret.txt'), 's');
    await symlink(outside, join(root, 'link-dir'));
    await symlink(join(outside, 'secret.txt'), join(root, 'link-file'));
    try {
      expect(paths(await scanAll(root, { include: ['secret.txt', 'link-*'] }))).toEqual([]);
      expect(paths(await scanAll(root, { types: ['symlink'] }))).toEqual(['link-dir', 'link-file']);
      expect(await isInside(root, join(root, 'a.txt'))).toBe(true);
      expect(await isInside(root, join(root, 'link-file'))).toBe(false); // 実パスで外を指す
      expect(await isInside(root, join(root, 'link-dir/secret.txt'))).toBe(false);
      expect(await isInside(root, join(root, 'missing'))).toBe(false);
    } finally {
      await rm(join(root, 'link-dir'));
      await rm(join(root, 'link-file'));
      await rm(outside, { recursive: true, force: true });
    }
  });
  it('読めないフォルダは onError に渡して続ける（root で実行している環境では権限が効かないため、そのときは省略）', async () => {
    await mkdir(join(root, 'locked'));
    await writeFile(join(root, 'locked/z.txt'), 'z');
    await chmod(join(root, 'locked'), 0o000);
    const errors: string[] = [];
    try {
      const got = paths(await scanAll(root, { include: ['*.txt'], onError: (p) => errors.push(p) }));
      expect(got).toContain('a.txt');
      if (process.getuid?.() !== 0) {
        expect(errors).toEqual(['locked']);
        expect(got).not.toContain('locked/z.txt');
      }
    } finally {
      await chmod(join(root, 'locked'), 0o755);
      await rm(join(root, 'locked'), { recursive: true });
    }
  });
  it('起点がフォルダでない・件数の上限・中断は例外', async () => {
    await expect(scanAll(join(root, 'a.txt'))).rejects.toThrow(/フォルダではありません/);
    await expect(scanAll(join(root, 'nothing'))).rejects.toThrow(ScanError);
    await expect(scanAll(root, { limit: 2 })).rejects.toThrow(/上限/);
    expect((await scanAll(root, { limit: 7 })).length).toBe(7);
    const ac = new AbortController();
    ac.abort();
    await expect(scanAll(root, { signal: ac.signal })).rejects.toThrow(/中断/);
  });
  it('ジェネレーターなので、途中でやめられる', async () => {
    let n = 0;
    for await (const _ of scan(root)) if (++n === 2) break;
    expect(n).toBe(2);
  });
});

describe('pathMatcher', () => {
  it('ファイル名だけの glob はどの深さでも、/ を含む glob は相対パス全体に当たる。空なら null', () => {
    const m = pathMatcher(['*.tmp', 'docs/**/*.md', '.git'])!;
    expect([m('a.tmp'), m('x/y/a.tmp'), m('docs/a/b.md'), m('other/b.md'), m('x/.git'), m('a.txt')]).toEqual([true, true, true, false, true, false]);
    expect(pathMatcher([])).toBeNull();
    expect(pathMatcher(undefined)).toBeNull();
    expect(pathMatcher(['*.TMP'], true)!('a.tmp')).toBe(true);
  });
});

describe('集計・補助', () => {
  it('summarize: 件数・サイズ・拡張子別・大きい順・古い順', async () => {
    const s = summarize(await scanAll(root, { exclude: ['node_modules'] }), 2);
    expect(s).toMatchObject({ files: 6, dirs: 0 });
    expect(s.bytes).toBe(1 + 100 + 1 + 50 + 10 + 1);
    expect(s.byExtension.txt).toEqual({ count: 3, bytes: 52 });
    expect(s.byExtension.jpg).toEqual({ count: 1, bytes: 100 }); // 拡張子は小文字にそろえる
    expect(paths(s.largest)).toEqual(['b.JPG', 'docs/deep/x.txt']);
    expect(paths(s.oldest)[0]).toBe('docs/readme.md');
  });
  it('humanSize / extensionOf', () => {
    expect([0, 1023, 1024, 1536, 1048576, 5 * 1024 ** 3, 1024 ** 5].map(humanSize)).toEqual(['0 B', '1023 B', '1.0 KB', '1.5 KB', '1.0 MB', '5.0 GB', '1024 TB']);
    expect(extensionOf('a/b/c.TAR.gz')).toBe('gz');
    expect(extensionOf('.bashrc')).toBe('');
    expect(extensionOf('noext')).toBe('');
    expect(extensionOf('dir.d/file')).toBe('');
  });
});
