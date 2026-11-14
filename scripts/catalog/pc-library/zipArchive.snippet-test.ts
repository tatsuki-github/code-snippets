import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkEntryName, crc32, createZip, extractZip, readZip, safeExtractPath, ZipError } from './zipArchive';

let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ziptest-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));
const has = (bin: string) => spawnSync('which', [bin]).status === 0;
const py = (script: string, ...args: string[]) => {
  const r = spawnSync('python3', ['-c', script, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`python: ${r.stderr}`);
  return r.stdout;
};
const names = (zip: Uint8Array) => readZip(zip).map((e) => e.name);
const T = new Date('2026-01-31T12:34:56Z');

describe('CRC-32', () => {
  it('標準のテストベクター', () => {
    expect(crc32(new TextEncoder().encode('123456789')).toString(16)).toBe('cbf43926');
    expect(crc32(new Uint8Array(0))).toBe(0);
    expect(crc32(new TextEncoder().encode('The quick brown fox jumps over the lazy dog')).toString(16)).toBe('414fa339');
  });
});

describe('作成 → 独立した実装（Python の zipfile・unzip）で読む', () => {
  const entries = [
    { name: '報告書/', mtime: T },
    { name: '報告書/概要.txt', data: '日本語の本文\n2 行目', mtime: T },
    { name: 'a b/空白 と (括弧).txt', data: 'x'.repeat(10_000), mtime: T },
    { name: 'empty.txt', data: '', mtime: T },
    { name: 'photo.bin', data: randomBytes(5000), store: true, mtime: T },
    { name: 'run.sh', data: '#!/bin/sh\necho hi\n', mode: 0o755, mtime: T },
  ];
  it('Python の zipfile で、一覧・中身・CRC・フォルダ・UTF-8 名・更新日時・権限が合う', async () => {
    const zip = createZip(entries, { comment: 'コメント' });
    const path = join(dir, 'made.zip');
    await writeFile(path, zip);
    const out = JSON.parse(py(`
import zipfile, json, sys
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
rows = []
for i in z.infolist():
    rows.append({"name": i.filename, "size": i.file_size, "comp": i.compress_type, "dt": list(i.date_time), "mode": (i.external_attr >> 16) & 0o7777, "utf8": bool(i.flag_bits & 0x800), "sample": z.read(i.filename)[:12].hex() if not i.is_dir() else ""})
print(json.dumps({"bad": bad, "comment": z.comment.decode("utf-8"), "rows": rows}, ensure_ascii=False))
`, path));
    expect(out.bad).toBeNull();
    expect(out.comment).toBe('コメント');
    expect(out.rows.map((r: { name: string }) => r.name)).toEqual(entries.map((e) => e.name));
    expect(out.rows.every((r: { utf8: boolean }) => r.utf8)).toBe(true);
    const byName = Object.fromEntries(out.rows.map((r: { name: string }) => [r.name, r]));
    expect(byName['報告書/概要.txt'].dt).toEqual([2026, 1, 31, 12, 34, 56]);
    expect(byName['a b/空白 と (括弧).txt'].comp).toBe(8); // 圧縮される
    expect(byName['photo.bin'].comp).toBe(0); // store
    expect(byName['empty.txt'].size).toBe(0);
    expect(byName['run.sh'].mode).toBe(0o755);
    expect(byName['報告書/'].mode).toBe(0o755);
  });
  it.skipIf(!has('unzip'))('unzip -t（標準のコマンド）で検査でき、展開するとファイル名・内容・更新日時が合う', async () => {
    const zip = createZip(entries);
    const path = join(dir, 'unzip.zip');
    await writeFile(path, zip);
    const t = spawnSync('unzip', ['-tq', path], { encoding: 'utf8' });
    expect(t.status, t.stdout + t.stderr).toBe(0);
    const out = join(dir, 'unzipped');
    await mkdir(out, { recursive: true });
    const x = spawnSync('unzip', ['-q', '-o', path, '-d', out], { encoding: 'utf8', env: { ...process.env, TZ: 'UTC', LANG: 'C.UTF-8' } });
    expect(x.status, x.stderr).toBe(0);
    expect(await readFile(join(out, '報告書/概要.txt'), 'utf8')).toBe('日本語の本文\n2 行目');
    expect(statSync(join(out, '報告書/概要.txt')).mtime.toISOString()).toBe('2026-01-31T12:34:56.000Z'); // 拡張タイムスタンプ（UTC）
    expect(statSync(join(out, 'run.sh')).mode & 0o777).toBe(0o755);
    expect(readFileSync(join(out, 'photo.bin')).equals(Buffer.from(entries[4]!.data as Uint8Array))).toBe(true);
  });
  it('大きなデータ（圧縮できるもの・できないもの・複数）の往復', () => {
    const big = Buffer.concat([randomBytes(2_000_000), Buffer.alloc(3_000_000, 'abc')]);
    const zip = createZip([{ name: 'big.bin', data: big }, { name: 'zeros.bin', data: new Uint8Array(10_000_000) }]);
    expect(zip.length).toBeLessThan(2_100_000); // ゼロの塊はほとんど縮む
    const [b, z] = readZip(zip, { maxRatio: 1_000_000 }); // 倍率が大きいので、既定の上限（1000 倍）では圧縮爆弾として拒否される
    expect(Buffer.from(b!.data()).equals(big)).toBe(true);
    expect(z!.data().length).toBe(10_000_000);
  });
  it('同じ入力なら同じバイト列（現在時刻に依存しない）。圧縮レベルを変えられる', () => {
    const a = createZip(entries);
    expect(Buffer.from(a).equals(Buffer.from(createZip(entries)))).toBe(true);
    const text = [{ name: 't.txt', data: 'abc '.repeat(50_000) }];
    expect(createZip(text, { level: 9 }).length).toBeLessThanOrEqual(createZip(text, { level: 1 }).length);
  });
  it('作成時の名前の検査: .. ・絶対・バックスラッシュ・制御文字・重複（大文字小文字を除く）・フォルダにデータ', () => {
    for (const bad of ['../x', 'a/../b', '/abs', 'C:/x', 'a\\b', 'a\0b', 'a\nb', '', './x', 'a/./b', 'x'.repeat(1025)]) expect(() => checkEntryName(bad), bad).toThrow(ZipError);
    expect(() => createZip([{ name: 'a.txt', data: '1' }, { name: 'A.TXT', data: '2' }])).toThrow(/重複/);
    expect(() => createZip([{ name: 'd/', data: 'x' }])).toThrow(/フォルダ/);
    expect(checkEntryName('日本語/資料.txt')).toBe('日本語/資料.txt');
    expect(checkEntryName('\u30AB\u3099.txt')).toBe('\u30AC.txt'); // NFC にそろえる
  });
  it('1980 年より前の日時は 1980 年にそろえる。2 秒刻みでも、拡張タイムスタンプで秒まで正確', () => {
    const z = createZip([{ name: 'old.txt', data: '1', mtime: new Date('1970-01-01T00:00:00Z') }, { name: 'odd.txt', data: '1', mtime: new Date('2026-01-31T12:34:57Z') }]);
    const [old, odd] = readZip(z);
    expect(old!.mtime.toISOString()).toBe('1970-01-01T00:00:00.000Z'); // UT フィールドは 1970 もそのまま
    expect(odd!.mtime.toISOString()).toBe('2026-01-31T12:34:57.000Z');
    expect(py(`import zipfile,sys;print(zipfile.ZipFile(sys.argv[1]).infolist()[0].date_time)`, (() => { const p = join(dir, 'old.zip'); require('node:fs').writeFileSync(p, z); return p; })())).toContain('(1980, 1, 1, 0, 0, 0)');
  });
});

describe('独立した実装で作った ZIP を読む', () => {
  it('Python の zipfile（deflate・store・UTF-8 名・フォルダ・コメント・空ファイル）', async () => {
    const path = join(dir, 'py.zip');
    py(`
import zipfile, sys
z = zipfile.ZipFile(sys.argv[1], 'w')
z.writestr(zipfile.ZipInfo('資料/'), b'')
z.writestr('資料/日本語.txt', 'こんにちは'.encode(), zipfile.ZIP_DEFLATED)
z.writestr('stored.bin', bytes(range(256)) * 10, zipfile.ZIP_STORED)
z.writestr('empty', b'')
z.writestr('big.txt', b'abc' * 100000, zipfile.ZIP_DEFLATED)
z.comment = 'py コメント'.encode()
z.close()`, path);
    const entries = readZip(new Uint8Array(await readFile(path)));
    expect(entries.map((e) => e.name)).toEqual(['資料/', '資料/日本語.txt', 'stored.bin', 'empty', 'big.txt']);
    expect(entries[0]).toMatchObject({ isDirectory: true });
    expect(new TextDecoder().decode(entries[1]!.data())).toBe('こんにちは');
    expect(entries[2]!.method).toBe(0);
    expect(Buffer.from(entries[2]!.data()).equals(Buffer.from(Array.from({ length: 2560 }, (_, i) => i % 256)))).toBe(true);
    expect(entries[3]!.data().length).toBe(0);
    expect(entries[4]!.size).toBe(300000);
    expect(entries[4]!.data().length).toBe(300000);
  });
  it.skipIf(!has('zip'))('Info-ZIP の zip コマンド（再帰・権限・シンボリックリンクを保存 -y）', async () => {
    const src = join(dir, 'zipsrc');
    await mkdir(join(src, 'sub'), { recursive: true });
    await writeFile(join(src, 'sub', 'a.txt'), 'content A');
    await writeFile(join(src, 'run.sh'), '#!/bin/sh\n', { mode: 0o755 });
    symlinkSync('sub/a.txt', join(src, 'link'));
    const out = join(dir, 'infozip.zip');
    expect(spawnSync('zip', ['-q', '-r', '-y', out, '.'], { cwd: src }).status).toBe(0);
    const entries = readZip(new Uint8Array(readFileSync(out)));
    const by = Object.fromEntries(entries.map((e) => [e.name, e]));
    expect(by['sub/a.txt']!.data().toString()).toBe(new TextEncoder().encode('content A').toString());
    expect(by['sub/']!.isDirectory).toBe(true);
    expect(by.link!.isSymlink).toBe(true); // リンクと分かる
    expect((by['run.sh']!.mode! & 0o111) !== 0).toBe(true);
  });
  it('UTF-8 フラグのない古い ZIP のファイル名（Windows 日本語版の Shift_JIS）を正しく読む。cp437 指定も可', async () => {
    const path = join(dir, 'sjis.zip');
    // Python は非 ASCII の名前を必ず UTF-8 フラグつきで書くので、同じ長さの ASCII の名前で作り、バイト列を Shift_JIS（cp932）の名前に差し替える
    py(`
import zipfile, sys
pairs = [('資料/報告書.txt', 'A' * 15), ('日本語ファイル.txt', 'B' * 18)]
z = zipfile.ZipFile(sys.argv[1], 'w')
for real, placeholder in pairs:
    assert len(real.encode('cp932')) == len(placeholder), (real, len(real.encode('cp932')))
    z.writestr(placeholder, b'data')
z.close()
raw = open(sys.argv[1], 'rb').read()
for real, placeholder in pairs:
    raw = raw.replace(placeholder.encode(), real.encode('cp932'))
open(sys.argv[1], 'wb').write(raw)`, path);
    const buf = new Uint8Array(await readFile(path));
    expect(names(buf)).toEqual(['資料/報告書.txt', '日本語ファイル.txt']);
    expect(names(buf)[0]).not.toContain('\ufffd');
    expect(readZip(buf, { legacyEncoding: 'cp437' })[0]!.name).not.toBe('資料/報告書.txt');
  });
  it('暗号化された ZIP（ZipCrypto）は検出して拒否する（中身を読もうとすると例外・展開は skipped）', async () => {
    if (!has('zip')) return;
    const src = join(dir, 'enc-src');
    await mkdir(src, { recursive: true });
    await writeFile(join(src, 'secret.txt'), 'top secret');
    const out = join(dir, 'enc.zip');
    spawnSync('zip', ['-q', '-P', 'pw', out, 'secret.txt'], { cwd: src });
    const buf = new Uint8Array(readFileSync(out));
    const [e] = readZip(buf);
    expect(e!.encrypted).toBe(true);
    expect(() => e!.data()).toThrow(/暗号化/);
    const r = await extractZip(buf, join(dir, 'enc-out'));
    expect(r.skipped).toEqual([{ name: 'secret.txt', reason: '暗号化されています' }]);
    expect(existsSync(join(dir, 'enc-out/secret.txt'))).toBe(false);
  });
});

describe('展開（extractZip）の安全性', () => {
  /** Python で、名前を検査しない ZIP（悪意のあるもの）を作る。 */
  const evilZip = async (name: string, members: [string, string][]) => {
    const path = join(dir, name);
    py(`
import zipfile, sys, json
z = zipfile.ZipFile(sys.argv[1], 'w')
for n, c in json.loads(sys.argv[2]):
    z.writestr(zipfile.ZipInfo(n), c)
z.close()`, path, JSON.stringify(members));
    return new Uint8Array(await readFile(path));
  };
  it('Zip Slip: ../ ・絶対パス・ドライブ文字・バックスラッシュで外へ出る名前は書かずに skipped に入れる', async () => {
    const out = join(dir, 'slip', 'dest');
    const buf = await evilZip('slip.zip', [['../evil1.txt', 'x'], ['/tmp/evil2.txt', 'x'], ['a/../../evil3.txt', 'x'], ['C:\\evil4.txt', 'x'], ['..\\evil5.txt', 'x'], ['dir\\..\\..\\evil6.txt', 'x'], ['ok/fine.txt', 'fine'], ['', 'x']]);
    const r = await extractZip(buf, out);
    expect(r.files).toEqual(['ok/fine.txt']);
    expect(r.skipped.map((s) => s.name)).toEqual(['../evil1.txt', '/tmp/evil2.txt', 'a/../../evil3.txt', 'C:\\evil4.txt', '..\\evil5.txt', 'dir\\..\\..\\evil6.txt', '']);
    for (const n of ['evil1', 'evil2', 'evil3', 'evil4', 'evil5', 'evil6']) {
      expect(existsSync(join(dir, 'slip', `${n}.txt`))).toBe(false);
      expect(existsSync(join(dir, `${n}.txt`))).toBe(false);
      expect(existsSync(`/tmp/${n}.txt`)).toBe(false);
    }
    expect(await readFile(join(out, 'ok/fine.txt'), 'utf8')).toBe('fine');
  });
  it('safeExtractPath: 正規化と拒否', () => {
    expect(safeExtractPath('a/b/c.txt')).toBe('a/b/c.txt');
    expect(safeExtractPath('./a//b')).toBe('a/b');
    expect(safeExtractPath('a\\b\\c')).toBe('a/b/c');
    for (const bad of ['', '/', '..', 'a/..', '../a', '/etc/passwd', 'C:/x', 'c:x', 'a\0b', '.']) expect(safeExtractPath(bad), bad).toBeNull();
  });
  it('展開先にあるシンボリックリンクを経由して外へ書く（先に仕込まれたリンク）も拒否する', async () => {
    const out = join(dir, 'linkdest');
    const outside = join(dir, 'outside');
    await mkdir(out, { recursive: true });
    await mkdir(outside, { recursive: true });
    symlinkSync(outside, join(out, 'escape'));
    const r = await extractZip(createZip([{ name: 'escape/pwned.txt', data: 'x' }, { name: 'safe.txt', data: 'y' }]), out);
    expect(r.files).toEqual(['safe.txt']);
    expect(r.skipped[0]!.reason).toMatch(/外を指しています/);
    expect(existsSync(join(outside, 'pwned.txt'))).toBe(false);
  });
  it('ZIP の中のシンボリックリンクは作らない', async () => {
    if (!has('zip')) return;
    const src = join(dir, 'sl-src');
    await mkdir(src, { recursive: true });
    await writeFile(join(src, 'real.txt'), 'r');
    symlinkSync('/etc/passwd', join(src, 'passwd-link'));
    const out = join(dir, 'sl.zip');
    spawnSync('zip', ['-q', '-y', out, 'real.txt', 'passwd-link'], { cwd: src });
    const r = await extractZip(new Uint8Array(readFileSync(out)), join(dir, 'sl-out'));
    expect(r.files).toEqual(['real.txt']);
    expect(r.skipped).toEqual([{ name: 'passwd-link', reason: 'シンボリックリンクは展開しません' }]);
    expect(existsSync(join(dir, 'sl-out/passwd-link'))).toBe(false);
  });
  it('上書きしない（overwrite: true のときだけ）。既存ファイルの内容は変わらない', async () => {
    const out = join(dir, 'ow');
    await mkdir(out, { recursive: true });
    await writeFile(join(out, 'a.txt'), 'ORIGINAL');
    const zip = createZip([{ name: 'a.txt', data: 'NEW' }, { name: 'b.txt', data: 'B' }]);
    const r = await extractZip(zip, out);
    expect(r.files).toEqual(['b.txt']);
    expect(r.skipped).toEqual([{ name: 'a.txt', reason: 'すでに同じ名前のファイルがあります（上書きしません）' }]);
    expect(await readFile(join(out, 'a.txt'), 'utf8')).toBe('ORIGINAL');
    await extractZip(zip, out, { overwrite: true });
    expect(await readFile(join(out, 'a.txt'), 'utf8')).toBe('NEW');
  });
  it('権限: 特殊ビット（setuid など）は引き継がず、実行ビットだけ。更新日時は引き継ぐ', async () => {
    const out = join(dir, 'perm');
    await extractZip(createZip([{ name: 'tool', data: 'x', mode: 0o4777, mtime: T }, { name: 'doc.txt', data: 'x', mode: 0o666, mtime: T }]), out);
    expect(statSync(join(out, 'tool')).mode & 0o7777).toBe(0o755);
    expect(statSync(join(out, 'doc.txt')).mode & 0o7777).toBe(0o644);
    expect(statSync(join(out, 'doc.txt')).mtime.toISOString()).toBe(T.toISOString());
  });
  it('filter で一部だけ展開。フォルダと空ファイルも作られる。大文字小文字だけが違う名前が複数あれば拒否', async () => {
    const out = join(dir, 'filt');
    const zip = createZip([{ name: 'keep/', mtime: T }, { name: 'keep/a.txt', data: 'a' }, { name: 'empty.txt', data: '' }, { name: 'skip/b.txt', data: 'b' }]);
    const r = await extractZip(zip, out, { filter: (e) => !e.name.startsWith('skip') });
    expect(r).toMatchObject({ files: ['keep/a.txt', 'empty.txt'], dirs: ['keep'] });
    expect(existsSync(join(out, 'skip'))).toBe(false);
    expect((await readFile(join(out, 'empty.txt'))).length).toBe(0);
    const dup = await evilZip('dupcase.zip', [['Same.txt', '1'], ['same.TXT', '2']]);
    await expect(extractZip(dup, join(dir, 'dupout'))).rejects.toThrow(/大文字小文字/);
  });
  it('圧縮爆弾: 展開後の合計・1 ファイル・倍率の上限で拒否する（展開前に判定する）', async () => {
    const bomb = createZip([{ name: 'zeros.bin', data: new Uint8Array(50_000_000) }]); // 5 万倍ほどに縮む
    expect(bomb.length).toBeLessThan(100_000);
    expect(() => readZip(bomb)).toThrow(/圧縮の倍率/);
    expect(() => readZip(bomb, { maxRatio: 1_000_000, maxEntryBytes: 10_000_000 })).toThrow(/1 ファイル/);
    expect(() => readZip(bomb, { maxRatio: 1_000_000, maxTotalBytes: 10_000_000 })).toThrow(/合計/);
    expect(readZip(bomb, { maxRatio: 1_000_000 })[0]!.data().length).toBe(50_000_000);
    const t = Date.now();
    await expect(extractZip(bomb, join(dir, 'bomb-out'))).rejects.toThrow(ZipError);
    expect(Date.now() - t).toBeLessThan(2000);
    expect(existsSync(join(dir, 'bomb-out/zeros.bin'))).toBe(false);
    const many = createZip(Array.from({ length: 50 }, (_, i) => ({ name: `f${i}`, data: 'x' })));
    expect(() => readZip(many, { maxEntries: 10 })).toThrow(/ファイル数/);
  });
  it('宣言したサイズより大きく展開されるデータ（サイズの偽装）は、メモリを使い切る前に止まる', () => {
    const zip = new Uint8Array(createZip([{ name: 'a.bin', data: new Uint8Array(1_000_000) }]));
    const dv = new DataView(zip.buffer);
    // 中央ディレクトリの「展開後のサイズ」を 100 バイトに書き換える
    const eocd = zip.length - 22;
    const cd = dv.getUint32(eocd + 16, true);
    dv.setUint32(cd + 24, 100, true);
    const [e] = readZip(zip, { maxRatio: 10_000_000 });
    expect(() => e!.data()).toThrow(/宣言より大きい|サイズ/);
  });
});

describe('壊れた・悪意のある入力', () => {
  const valid = createZip([{ name: 'a.txt', data: 'hello hello hello hello' }, { name: 'dir/b.txt', data: 'world'.repeat(100) }]);
  it('ZIP ではない・小さい・空・終端がない', () => {
    for (const bad of [new Uint8Array(0), new Uint8Array(10), new TextEncoder().encode('not a zip file at all, just text.......'), randomBytes(1000), valid.subarray(0, valid.length - 5), valid.subarray(10)]) expect(() => readZip(bad)).toThrow(ZipError);
  });
  it('CRC が違う・データが壊れている・ローカルヘッダーが壊れている', () => {
    const flip = (at: number) => {
      const c = new Uint8Array(valid);
      c[at] = c[at]! ^ 0xff;
      return c;
    };
    const first = readZip(valid)[0]!;
    void first;
    // ファイルデータの途中の 1 バイト
    const dataStart = 30 + 'a.txt'.length + 9;
    expect(() => readZip(flip(dataStart + 2))[0]!.data()).toThrow(ZipError);
    expect(() => readZip(flip(0))[0]!.data()).toThrow(/ローカルヘッダー/);
  });
  it('ZIP64 の目印・分割 ZIP は非対応と分かる', () => {
    const z = new Uint8Array(valid);
    const dv = new DataView(z.buffer);
    dv.setUint16(z.length - 22 + 10, 0xffff, true);
    expect(() => readZip(z)).toThrow(/ZIP64/);
    const z2 = new Uint8Array(valid);
    new DataView(z2.buffer).setUint16(z2.length - 22 + 4, 1, true);
    expect(() => readZip(z2)).toThrow(/分割/);
  });
  it('ランダムに壊した ZIP を 3000 回読んでも、ZipError 以外の例外・無限ループ・巨大なメモリ確保が起きない', () => {
    let seed = 12345;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    const t = Date.now();
    for (let i = 0; i < 3000; i++) {
      const c = new Uint8Array(valid);
      for (let k = 0; k < 1 + rnd(6); k++) c[rnd(c.length)] = rnd(256);
      const cut = rnd(4) === 0 ? c.subarray(0, rnd(c.length)) : c;
      try {
        for (const e of readZip(cut, { maxTotalBytes: 1_000_000, maxEntryBytes: 1_000_000 })) {
          try {
            e.data();
          } catch (err) {
            expect(err).toBeInstanceOf(ZipError);
          }
        }
      } catch (err) {
        expect(err, `#${i}: ${(err as Error).stack}`).toBeInstanceOf(ZipError);
      }
    }
    expect(Date.now() - t).toBeLessThan(20_000);
  });
  it('展開（extractZip）も、壊れた ZIP では何も書かずに ZipError', async () => {
    const out = join(dir, 'broken-out');
    await expect(extractZip(valid.subarray(0, 50), out)).rejects.toThrow(ZipError);
    const c = new Uint8Array(valid);
    const dataStart = 30 + 'a.txt'.length + 9; // 最初のファイルのデータの位置（ローカルヘッダー + 名前 + 拡張フィールド）
    c[dataStart + 2] = c[dataStart + 2]! ^ 0xff;
    await expect(extractZip(c, join(dir, 'broken2'))).rejects.toThrow(ZipError);
    expect(existsSync(join(dir, 'broken2/a.txt'))).toBe(false); // CRC が合わないものは書かない
  });
});
