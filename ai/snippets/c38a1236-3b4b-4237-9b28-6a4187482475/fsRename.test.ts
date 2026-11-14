import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlan, checkPlan, undo, type FsOp } from './fsPlan';
import { formatDate, orderMoves, planRename, planSort, RenameError, sanitizeName, splitName, type RenameRule } from './fsRename';

const rename = (paths: string[], rules: RenameRule[], options = {}) => planRename(paths.map((path) => ({ path, mtimeMs: Date.UTC(2026, 0, 31, 20, 30, 5) })), rules, options);
const map = (plan: { renames: { from: string; to: string }[] }) => Object.fromEntries(plan.renames.map((r) => [r.from, r.to]));

describe('補助関数', () => {
  it('splitName: ドットファイル・複数のドット・フォルダ', () => {
    expect(splitName('a/b/c.tar.gz')).toEqual({ dir: 'a/b', name: 'c.tar', ext: '.gz' });
    expect(splitName('.bashrc')).toEqual({ dir: '', name: '.bashrc', ext: '' });
    expect(splitName('dir.d/file')).toEqual({ dir: 'dir.d', name: 'file', ext: '' });
    expect(splitName('x.')).toEqual({ dir: '', name: 'x', ext: '.' });
  });
  it('formatDate: 時差で日付が変わる', () => {
    const t = Date.UTC(2026, 0, 31, 20, 30, 5);
    expect(formatDate(t, 'YYYYMMDD_HHmmss')).toBe('20260131_203005');
    expect(formatDate(t, 'YYYY-MM-DD', 540)).toBe('2026-02-01'); // 日本時間では翌日
    expect(formatDate(t, 'YYYY/MM', -600)).toBe('2026/01');
  });
  it('sanitizeName: 使えない文字・予約語・末尾のドットと空白・長すぎる名前', () => {
    expect(sanitizeName('a<b>c:d"e/f\\g|h?i*j', '.txt')).toEqual({ name: 'a_b_c_d_e_f_g_h_i_j', ext: '.txt' });
    expect(sanitizeName('CON')).toEqual({ name: '_CON', ext: '' });
    expect(sanitizeName('lpt1')).toEqual({ name: '_lpt1', ext: '' });
    expect(sanitizeName('console')).toEqual({ name: 'console', ext: '' }); // 予約語そのものだけ
    expect(sanitizeName('name. . ', '.txt . ')).toEqual({ name: 'name', ext: '.txt' });
    expect(sanitizeName('...')).toEqual({ name: '_', ext: '' });
    expect(sanitizeName('a\u0000b\u001fc')).toEqual({ name: 'a_b_c', ext: '' });
    const long = sanitizeName('あ'.repeat(200), '.pdf');
    expect(new TextEncoder().encode(long.name + long.ext).length).toBeLessThanOrEqual(240);
    expect(long.ext).toBe('.pdf');
  });
});

describe('planRename: ルール', () => {
  it('置換: 最初の 1 か所・すべて・大文字小文字無視・正規表現（グループ）', () => {
    expect(map(rename(['a_a_a.txt'], [{ type: 'replace', find: 'a', with: 'X' }]))).toEqual({ 'a_a_a.txt': 'X_a_a.txt' });
    expect(map(rename(['a_a_a.txt'], [{ type: 'replace', find: 'a', with: 'X', all: true }]))).toEqual({ 'a_a_a.txt': 'X_X_X.txt' });
    expect(map(rename(['Photo.txt'], [{ type: 'replace', find: 'PHOTO', with: '写真', ignoreCase: true }]))).toEqual({ 'Photo.txt': '写真.txt' });
    expect(map(rename(['IMG_1234.jpg'], [{ type: 'replace', find: '^IMG_(\\d+)$', with: '写真-$1', regex: true }]))).toEqual({ 'IMG_1234.jpg': '写真-1234.jpg' });
    expect(map(rename(['a.b.c.txt'], [{ type: 'replace', find: '.', with: '_', all: true }]))).toEqual({ 'a.b.c.txt': 'a_b_c.txt' }); // 拡張子は変えない
    expect(map(rename(['x.txt'], [{ type: 'replace', find: '$&', with: 'Y' }]))).toEqual({}); // 記号は文字として扱う
  });
  it('置換の不正な指定は例外（空・不正な正規表現・長すぎる正規表現）', () => {
    expect(() => rename(['a.txt'], [{ type: 'replace', find: '', with: 'x' }])).toThrow(RenameError);
    expect(() => rename(['a.txt'], [{ type: 'replace', find: '(', with: 'x', regex: true }])).toThrow(/正規表現が不正/);
    expect(() => rename(['a.txt'], [{ type: 'replace', find: 'a'.repeat(201), with: 'x', regex: true }])).toThrow(/長すぎ/);
    expect(() => rename(['a.txt'], [])).toThrow(/ルールが空/);
  });
  it('大文字小文字・区切り', () => {
    const c = (to: 'lower' | 'upper' | 'title' | 'kebab' | 'snake', p: string) => Object.values(map(rename([p], [{ type: 'case', to }])))[0];
    expect(c('lower', 'ABC Def.TXT')).toBe('abc def.TXT');
    expect(c('upper', 'abc.txt')).toBe('ABC.txt');
    expect(c('title', 'hello wORLD_foo-bar.md')).toBe('Hello World_Foo-Bar.md');
    expect(c('kebab', 'My File_name camelCase.txt')).toBe('my-file-name-camel-case.txt');
    expect(c('snake', 'My File-name.txt')).toBe('my_file_name.txt');
    expect(c('kebab', '日本語 ファイル.txt')).toBe('日本語-ファイル.txt');
  });
  it('拡張子: 小文字にする・置き換える・なくす', () => {
    expect(map(rename(['a.JPEG', 'b.Jpg', 'c.png'], [{ type: 'ext', lower: true, map: { jpeg: 'jpg' } }]))).toEqual({ 'a.JPEG': 'a.jpg', 'b.Jpg': 'b.jpg' });
    expect(map(rename(['a.tmp'], [{ type: 'ext', map: { tmp: '' } }]))).toEqual({ 'a.tmp': 'a' });
    expect(map(rename(['a.txt'], [{ type: 'ext', map: { txt: '.md' } }]))).toEqual({ 'a.txt': 'a.md' });
  });
  it('連番: 数字を考慮した並び（file2 は file10 より前）・桁・開始・間隔・前後', () => {
    const p = rename(['file10.txt', 'file2.txt', 'file1.txt'], [{ type: 'number', pad: 3, start: 10, step: 5, separator: '-' }]);
    expect(map(p)).toEqual({ 'file1.txt': '010-file1.txt', 'file2.txt': '015-file2.txt', 'file10.txt': '020-file10.txt' });
    expect(map(rename(['a.txt', 'b.txt'], [{ type: 'number', position: 'suffix' }]))).toEqual({ 'a.txt': 'a_1.txt', 'b.txt': 'b_2.txt' });
  });
  it('日付: 更新日時から（時差つき）。更新日時がなければ例外', () => {
    expect(map(rename(['a.jpg'], [{ type: 'date', format: 'YYYYMMDD' }]))).toEqual({ 'a.jpg': '20260131_a.jpg' });
    expect(map(rename(['a.jpg'], [{ type: 'date', format: 'YYYY-MM-DD', position: 'suffix', separator: '@' }], { tzOffsetMinutes: 540 }))).toEqual({ 'a.jpg': 'a@2026-02-01.jpg' });
    expect(() => planRename([{ path: 'a.jpg' }], [{ type: 'date' }])).toThrow(/更新日時/);
  });
  it('空白の整理・全角英数の半角化・NFD の正規化・テンプレート', () => {
    expect(map(rename(['  a　　b   c .txt'], [{ type: 'trim' }]))).toEqual({ '  a　　b   c .txt': 'a b c.txt' });
    expect(map(rename(['ＡＢＣ１２３.txt'], [{ type: 'normalize', form: 'NFKC' }]))).toEqual({ 'ＡＢＣ１２３.txt': 'ABC123.txt' });
    expect(map(rename(['ガ.txt'], [{ type: 'normalize' }]))).toEqual({ 'ガ.txt': 'ガ.txt' }); // カ + ゛ → ガ
    expect(map(rename(['photos/trip/a.jpg'], [{ type: 'template', template: '{parent}_{date}_{index}_{name}{ext}' }]))).toEqual({ 'photos/trip/a.jpg': 'photos/trip/trip_20260131_1_a.jpg' });
  });
  it('フォルダの中のファイルはそのフォルダの中で名前だけが変わり、ルールは順に適用される', () => {
    const p = rename(['d/e/X Y.JPEG'], [{ type: 'case', to: 'kebab' }, { type: 'ext', lower: true, map: { jpeg: 'jpg' } }, { type: 'number' }]);
    expect(map(p)).toEqual({ 'd/e/X Y.JPEG': 'd/e/1_x-y.jpg' });
    expect(p.ops).toEqual([{ op: 'move', from: 'd/e/X Y.JPEG', to: 'd/e/1_x-y.jpg' }]);
  });
  it('名前が変わらないものは skipped に入り、ops に出ない。新しい名前が不正なら例外', () => {
    const p = rename(['a.txt', 'B.txt'], [{ type: 'case', to: 'lower' }]);
    expect(p.skipped).toEqual([{ path: 'a.txt', reason: '変わりません' }]);
    expect(p.ops).toHaveLength(1);
    expect(() => rename(['a.txt'], [{ type: 'template', template: '' }])).toThrow(/不正/);
    expect(() => rename(['a.txt'], [{ type: 'replace', find: 'a', with: '/' }])).toThrow(/不正/);
    expect(() => rename(['a.txt'], [{ type: 'replace', find: 'a', with: '\\', }])).toThrow(/不正/);
    expect(() => rename(['a.txt', 'a.txt'], [{ type: 'trim' }])).toThrow(/重複/);
  });
});

describe('planRename: 衝突と順序', () => {
  const lower: RenameRule[] = [{ type: 'case', to: 'lower' }];
  it('同じ名前になるものは、既定ではエラー（誰と衝突したか分かる）', () => {
    expect(() => rename(['A.txt', 'B.txt'], [{ type: 'replace', find: '^[AB]$', with: 'c', regex: true }])).toThrow(/名前が重複します/);
    expect(() => rename(['A.txt', 'b.txt'], [{ type: 'replace', find: 'A', with: 'b' }])).toThrow(/b\.txt/);
  });
  it('suffix: 番号をつける。skip: 衝突したものだけ飛ばす', () => {
    const rules: RenameRule[] = [{ type: 'replace', find: '写真', with: 'photo' }];
    const p = rename(['写真.txt', 'photo.txt', 'x/写真.txt'], rules, { onConflict: 'suffix' });
    expect(map(p)).toEqual({ '写真.txt': 'photo (2).txt', 'x/写真.txt': 'x/photo.txt' });
    const q = rename(['写真.txt', 'photo.txt'], rules, { onConflict: 'skip' });
    expect(q.ops).toEqual([]);
    expect(q.skipped).toEqual(expect.arrayContaining([{ path: '写真.txt', reason: expect.stringContaining('重複') }, { path: 'photo.txt', reason: '変わりません' }]));
  });
  it('動かないファイルの場所には、ほかのファイルを入れない（動かない側が後から決まっても）', () => {
    // a.txt は名前が変わらない。b.txt は a.txt になろうとする → 衝突
    expect(() => rename(['a.txt', 'B.txt'], [{ type: 'replace', find: 'B', with: 'a' }])).toThrow(/重複/);
    expect(() => rename(['B.txt', 'a.txt'], [{ type: 'replace', find: 'B', with: 'a' }])).toThrow(/重複/);
    const skip = rename(['B.txt', 'a.txt'], [{ type: 'replace', find: 'B', with: 'a' }], { onConflict: 'skip' });
    expect(skip.ops).toEqual([]);
    // 飛ばしたことで、別のファイルの行き先がふさがる場合も、安定するまで見直す
    const chain = planRename([{ path: 'x1.txt' }, { path: 'x2.txt' }], [{ type: 'replace', find: 'x1', with: 'x2' }, { type: 'replace', find: 'x2', with: 'x3' }], { onConflict: 'skip' });
    const names = chain.renames.map((r) => r.to);
    expect(new Set(names).size).toBe(names.length); // 同じ行き先は 1 つもない
  });
  it('existing: すでにあるほかのファイルと同じ名前にしない（大文字小文字も区別しない）', () => {
    expect(() => rename(['a.txt'], [{ type: 'replace', find: 'a', with: 'b' }], { existing: ['B.TXT'] })).toThrow(/同じ名前のファイルがあります/);
    expect(map(rename(['a.txt'], [{ type: 'replace', find: 'a', with: 'b' }], { existing: ['B.TXT'], caseInsensitive: false }))).toEqual({ 'a.txt': 'b.txt' });
    expect(map(rename(['a.txt'], [{ type: 'replace', find: 'a', with: 'b' }], { existing: ['B.TXT'], onConflict: 'suffix' }))).toEqual({ 'a.txt': 'b (2).txt' });
  });
  it('玉突き（2.txt→1.txt・3.txt→2.txt）は、先に空く方から順に並ぶ', () => {
    const p = planRename([{ path: '2.txt' }, { path: '3.txt' }], [{ type: 'template', template: '{index}{ext}' }]);
    expect(p.ops).toEqual([{ op: 'move', from: '2.txt', to: '1.txt' }, { op: 'move', from: '3.txt', to: '2.txt' }]);
    // 逆順に並んでいても、実行順は先に空く方から
    const ops = orderMoves([{ from: '1.txt', to: '2.txt' }, { from: '2.txt', to: '3.txt' }, { from: '3.txt', to: '4.txt' }], (s) => s);
    expect(ops).toEqual([{ op: 'move', from: '3.txt', to: '4.txt' }, { op: 'move', from: '2.txt', to: '3.txt' }, { op: 'move', from: '1.txt', to: '2.txt' }]);
  });
  it('入れ替え・3 つの輪は、一時的な名前を挟んで解ける', () => {
    const swap = orderMoves([{ from: 'a.txt', to: 'b.txt' }, { from: 'b.txt', to: 'a.txt' }], (s) => s);
    expect(swap).toEqual([{ op: 'move', from: 'a.txt', to: 'a.fsplan-tmp-1.txt' }, { op: 'move', from: 'b.txt', to: 'a.txt' }, { op: 'move', from: 'a.fsplan-tmp-1.txt', to: 'b.txt' }]);
    const ring = orderMoves([{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }], (s) => s);
    expect(ring).toHaveLength(4);
    // 輪 + 玉突きが混ざっていても、すべての行き先が最後にそろう
    const mixed = orderMoves([{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }, { from: 'c', to: 'd' }, { from: 'd', to: 'e' }], (s) => s);
    const fs = new Map([['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']]);
    for (const o of mixed as { from: string; to: string }[]) {
      expect(fs.has(o.to), `行き先 ${o.to} は空いている`).toBe(false);
      fs.set(o.to, fs.get(o.from)!);
      fs.delete(o.from);
    }
    expect([...fs].sort()).toEqual([['a', 'B'], ['b', 'A'], ['d', 'C'], ['e', 'D']]);
  });
});

describe('実ファイルでの実行（fsPlan と組み合わせ）', () => {
  const setup = async (files: Record<string, string>) => {
    const root = await mkdtemp(join(tmpdir(), 'fsrename-'));
    for (const [p, c] of Object.entries(files)) {
      await mkdir(join(root, p, '..'), { recursive: true });
      await writeFile(join(root, p), c);
    }
    return root;
  };
  const files = async (root: string) => (await readdir(root)).sort();
  it('リネームを dry-run → 実行 → 取り消し', async () => {
    const root = await setup({ 'IMG 1.JPEG': '1', 'IMG 2.JPEG': '2', 'メモ.txt': 'm' });
    try {
      const plan = planRename((await files(root)).map((path) => ({ path, mtimeMs: Date.UTC(2026, 0, 1) })), [{ type: 'replace', find: 'IMG ', with: '写真', all: true }, { type: 'ext', lower: true, map: { jpeg: 'jpg' } }], { existing: await files(root) });
      expect((await applyPlan(root, plan.ops)).dryRun).toBe(true);
      expect(await files(root)).toEqual(['IMG 1.JPEG', 'IMG 2.JPEG', 'メモ.txt']);
      const r = await applyPlan(root, plan.ops, { dryRun: false });
      expect(r.failed).toBeUndefined();
      expect(await files(root)).toEqual(['メモ.txt', '写真1.jpg', '写真2.jpg']);
      expect(await readFile(join(root, '写真2.jpg'), 'utf8')).toBe('2');
      await undo(root, r.journal);
      expect(await files(root)).toEqual(['IMG 1.JPEG', 'IMG 2.JPEG', 'メモ.txt']);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  it('入れ替え（a↔b）を実際に実行しても、中身が失われない。取り消しで元に戻る', async () => {
    const root = await setup({ 'a.txt': 'AAA', 'b.txt': 'BBB' });
    try {
      const ops = orderMoves([{ from: 'a.txt', to: 'b.txt' }, { from: 'b.txt', to: 'a.txt' }], (s) => s) as FsOp[];
      expect(await checkPlan(root, ops)).toEqual([]);
      const r = await applyPlan(root, ops, { dryRun: false });
      expect(r.failed).toBeUndefined();
      expect([await readFile(join(root, 'a.txt'), 'utf8'), await readFile(join(root, 'b.txt'), 'utf8')]).toEqual(['BBB', 'AAA']);
      expect(await files(root)).toEqual(['a.txt', 'b.txt']); // 一時的な名前は残らない
      await undo(root, r.journal);
      expect([await readFile(join(root, 'a.txt'), 'utf8'), await readFile(join(root, 'b.txt'), 'utf8')]).toEqual(['AAA', 'BBB']);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  it('玉突きの詰め直し（1.txt を消したあとの 2.txt・3.txt を 1.txt・2.txt に）が実行できる', async () => {
    const root = await setup({ '2.txt': 'two', '3.txt': 'three' });
    try {
      const plan = planRename([{ path: '2.txt' }, { path: '3.txt' }], [{ type: 'template', template: '{index}{ext}' }], { existing: ['2.txt', '3.txt'] });
      const r = await applyPlan(root, plan.ops, { dryRun: false });
      expect(r.failed).toBeUndefined();
      expect([await readFile(join(root, '1.txt'), 'utf8'), await readFile(join(root, '2.txt'), 'utf8')]).toEqual(['two', 'three']);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe('planSort', () => {
  const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 12);
  const items = [
    { path: 'a.JPG', size: 5_000_000, mtimeMs: day(2025, 12, 31) },
    { path: 'sub/b.pdf', size: 100, mtimeMs: day(2026, 1, 15) },
    { path: 'c.mp4', size: 900_000_000, mtimeMs: day(2026, 1, 20) },
    { path: 'd.xyz', size: 1, mtimeMs: day(2026, 2, 1) },
    { path: 'e.txt', size: 2000, mtimeMs: day(2026, 2, 1) },
  ];
  it('拡張子の種類のフォルダへ（既定の種類・大文字小文字無視・その他）', () => {
    expect(map(planSort(items, [{ by: 'extension' }]))).toEqual({ 'a.JPG': '画像/a.JPG', 'sub/b.pdf': '文書/b.pdf', 'c.mp4': '動画/c.mp4', 'd.xyz': 'その他/d.xyz', 'e.txt': '文書/e.txt' });
    expect(map(planSort(items, [{ by: 'extension', map: { 写真: ['jpg'] }, other: '未分類' }]))).toMatchObject({ 'a.JPG': '写真/a.JPG', 'e.txt': '未分類/e.txt' });
  });
  it('更新日（時差つき）・サイズ・パターン・ルールの重ね合わせ・baseDir', () => {
    expect(map(planSort(items, [{ by: 'date', format: 'YYYY/MM' }], { tzOffsetMinutes: 540 }))).toMatchObject({ 'a.JPG': '2025/12/a.JPG', 'sub/b.pdf': '2026/01/b.pdf' });
    expect(map(planSort(items, [{ by: 'size', classes: [{ max: 1000, folder: '小' }, { max: 10_000_000, folder: '中' }], rest: '大' }]))).toEqual({ 'a.JPG': '中/a.JPG', 'sub/b.pdf': '小/b.pdf', 'c.mp4': '大/c.mp4', 'd.xyz': '小/d.xyz', 'e.txt': '中/e.txt' });
    expect(map(planSort(items, [{ by: 'pattern', patterns: [{ glob: '*.{jpg,png}', folder: '写真/整理前' }, { glob: 'sub/**', folder: 'サブ' }], other: 'ほか' }]))).toEqual({ 'a.JPG': '写真/整理前/a.JPG', 'sub/b.pdf': 'サブ/b.pdf', 'c.mp4': 'ほか/c.mp4', 'd.xyz': 'ほか/d.xyz', 'e.txt': 'ほか/e.txt' });
    expect(map(planSort(items.slice(0, 2), [{ by: 'extension' }, { by: 'date', format: 'YYYY' }], { baseDir: '/整理済み/' }))).toEqual({ 'a.JPG': '整理済み/画像/2025/a.JPG', 'sub/b.pdf': '整理済み/文書/2026/b.pdf' });
    expect(map(planSort(items.slice(1, 2), [{ by: 'extension' }], { flatten: false }))).toEqual({ 'sub/b.pdf': '文書/sub/b.pdf' });
  });
  it('すでに正しい場所にあるものは動かさない。必要な情報（サイズ・更新日時）がなければ例外', () => {
    const p = planSort([{ path: '画像/a.jpg' }, { path: 'b.png' }], [{ by: 'extension' }]);
    expect(p.ops).toEqual([{ op: 'move', from: 'b.png', to: '画像/b.png' }].map((o) => o) as FsOp[]);
    expect(p.skipped).toEqual([{ path: '画像/a.jpg', reason: 'すでに正しい場所にあります' }]);
    expect(() => planSort([{ path: 'a.jpg' }], [{ by: 'date' }])).toThrow(/更新日時/);
    expect(() => planSort([{ path: 'a.jpg' }], [{ by: 'size', classes: [], rest: 'x' }])).toThrow(/サイズ/);
    expect(() => planSort([], [])).toThrow(/ルールが空/);
  });
  it('別のフォルダの同じ名前のファイルが衝突したら、エラー・番号・飛ばすから選べる', () => {
    const two = [{ path: 'x/a.jpg' }, { path: 'y/a.jpg' }];
    expect(() => planSort(two, [{ by: 'extension' }])).toThrow(/名前が重複します/);
    expect(map(planSort(two, [{ by: 'extension' }], { onConflict: 'suffix' }))).toEqual({ 'x/a.jpg': '画像/a.jpg', 'y/a.jpg': '画像/a (2).jpg' });
    expect(planSort(two, [{ by: 'extension' }], { onConflict: 'skip' }).renames).toEqual([{ from: 'x/a.jpg', to: '画像/a.jpg' }]);
    expect(() => planSort([{ path: 'x/a.jpg' }], [{ by: 'extension' }], { existing: ['画像/A.JPG'] })).toThrow(/重複/);
  });
  it('フォルダ名に使えない文字は置き換える（ルールに / や : が入っていても外へ出られない）', () => {
    const p = planSort([{ path: 'a.txt' }], [{ by: 'extension', map: { '../x:y': ['txt'] } }]);
    expect(p.renames[0]!.to).toBe('.._x_y/a.txt'.replace('.._x_y', '.._x_y'));
    expect(p.renames[0]!.to.split('/').includes('..')).toBe(false);
  });
});
