import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ConfigError, acquireInstanceLock, appDirs, atomicWriteFile, createRotatingLogger, createSettingsStore, installCrashReporter, listLogFiles, loadLayeredConfig, type ConfigSchema,
} from './appState';

let dir = '';
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'appstate-')); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('loadLayeredConfig', () => {
  const schema: ConfigSchema = {
    port: { type: 'number', default: 8080, env: 'APP_PORT', min: 1, max: 65535 },
    mode: { type: 'string', default: 'dev', choices: ['dev', 'prod'], env: 'APP_MODE' },
    verbose: { type: 'boolean', default: false, env: 'APP_VERBOSE' },
    include: { type: 'string[]', env: 'APP_INCLUDE' },
    dryRun: { type: 'boolean', flag: 'dry-run' },
  };
  it('優先順位: 既定値 < 設定ファイル（後ろが優先）< 環境変数 < フラグ。出どころも返す', async () => {
    const f1 = join(dir, 'a.json');
    const f2 = join(dir, 'b.json');
    await writeFile(f1, JSON.stringify({ port: 1000, mode: 'prod' }));
    await writeFile(f2, JSON.stringify({ port: 2000 }));
    const r = await loadLayeredConfig({ schema, files: [f1, join(dir, 'none.json'), f2], env: { APP_VERBOSE: 'yes', APP_PORT: '3000' }, argv: ['build', '--port', '4000', '--no-verbose', 'x'] });
    expect(r.values).toMatchObject({ port: 4000, mode: 'prod', verbose: false });
    expect(r.sources).toMatchObject({ port: 'flag:--port', mode: `file:${f1}`, verbose: 'flag:--verbose' });
    expect(r.positionals).toEqual(['build', 'x']);
    const e = await loadLayeredConfig({ schema, files: [f1, f2], env: { APP_PORT: '3000' } });
    expect([e.values.port, e.sources.port]).toEqual([3000, 'env:APP_PORT']);
    const d = await loadLayeredConfig({ schema });
    expect([d.values.port, d.sources.port, d.values.include]).toEqual([8080, 'default', undefined]);
  });
  it('フラグの書き方: --k=v・--k v・繰り返し・カンマ・--no-・-- 以降は位置引数・フラグ名の別名', async () => {
    const r = await loadLayeredConfig({ schema, argv: ['--port=99', '--include', 'a', '--include=b,c', '--dry-run', 'cmd', '--', '--port', '--x'] });
    expect(r.values).toMatchObject({ port: 99, include: ['a', 'b', 'c'], dryRun: true });
    expect(r.positionals).toEqual(['cmd', '--port', '--x']);
    expect((await loadLayeredConfig({ schema, argv: ['--no-dry-run'] })).values.dryRun).toBe(false);
    expect((await loadLayeredConfig({ schema, env: { APP_INCLUDE: 'x, y,,z' } })).values.include).toEqual(['x', 'y', 'z']);
  });
  it('型・範囲・選択肢の誤りは、キーと出どころを含むエラー', async () => {
    await expect(loadLayeredConfig({ schema, env: { APP_PORT: 'abc' } })).rejects.toThrow(/port: 数値.*env:APP_PORT/);
    await expect(loadLayeredConfig({ schema, argv: ['--port', '0'] })).rejects.toThrow(/1 以上.*flag:--port/);
    await expect(loadLayeredConfig({ schema, argv: ['--port', '70000'] })).rejects.toThrow(/65535 以下/);
    await expect(loadLayeredConfig({ schema, argv: ['--port', ''] })).rejects.toThrow(/数値/);
    await expect(loadLayeredConfig({ schema, argv: ['--port', 'Infinity'] })).rejects.toThrow(/数値/);
    await expect(loadLayeredConfig({ schema, env: { APP_MODE: 'staging' } })).rejects.toThrow(/dev \/ prod.*staging/);
    await expect(loadLayeredConfig({ schema, env: { APP_VERBOSE: 'maybe' } })).rejects.toThrow(/true \/ false/);
    await expect(loadLayeredConfig({ schema, argv: ['--port'] })).rejects.toThrow(/値がありません/);
    await expect(loadLayeredConfig({ schema, argv: ['--nope'] })).rejects.toThrow(/未知のオプション: ?--nope|未知のオプションです: --nope/);
    await expect(loadLayeredConfig({ schema, argv: ['--no-dry-run=1'] })).rejects.toThrow(ConfigError);
    expect((await loadLayeredConfig({ schema, argv: ['--nope'], strict: false })).values.port).toBe(8080);
  });
  it('設定ファイルが壊れている・配列・未知のキー・型違いはエラー。__proto__ は無視して汚染しない', async () => {
    const f = join(dir, 'c.json');
    await writeFile(f, '{ broken');
    await expect(loadLayeredConfig({ schema, files: [f] })).rejects.toThrow(/JSON が壊れて/);
    await writeFile(f, '[1]');
    await expect(loadLayeredConfig({ schema, files: [f] })).rejects.toThrow(/オブジェクト/);
    await writeFile(f, '{"unknown": 1}');
    await expect(loadLayeredConfig({ schema, files: [f] })).rejects.toThrow(/未知の設定/);
    await writeFile(f, '{"port": "8080"}');
    expect((await loadLayeredConfig({ schema, files: [f] })).values.port).toBe(8080); // 数字の文字列は受け付ける
    await writeFile(f, '{"port": true}');
    await expect(loadLayeredConfig({ schema, files: [f] })).rejects.toThrow(/port/);
    await writeFile(f, '{"__proto__": {"polluted": true}, "mode": "prod"}');
    const r = await loadLayeredConfig({ schema, files: [f] });
    expect(r.values.mode).toBe('prod');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(r.values)).toBeNull();
    await writeFile(f, '\uFEFF{"mode":"prod"}');
    expect((await loadLayeredConfig({ schema, files: [f] })).values.mode).toBe('prod');
    const evil = JSON.parse('{"__proto__": {"type": "string"}}') as ConfigSchema; // 自分のキーとしての __proto__
    await expect(loadLayeredConfig({ schema: evil })).rejects.toThrow(/使えないキー名/);
  });
});

describe('appDirs', () => {
  it('OS ごとの場所。XDG は絶対パスだけ尊重。不正なアプリ名は拒否', () => {
    expect(appDirs('app', { platform: 'linux', env: {}, home: '/home/u' })).toEqual({ config: '/home/u/.config/app', data: '/home/u/.local/share/app', logs: '/home/u/.local/state/app/logs', cache: '/home/u/.cache/app' });
    expect(appDirs('app', { platform: 'linux', env: { XDG_CONFIG_HOME: '/x', XDG_DATA_HOME: 'relative' }, home: '/home/u' })).toMatchObject({ config: '/x/app', data: '/home/u/.local/share/app' });
    expect(appDirs('app', { platform: 'darwin', env: {}, home: '/Users/u' })).toMatchObject({ config: '/Users/u/Library/Application Support/app', logs: '/Users/u/Library/Logs/app' });
    const win = appDirs('app', { platform: 'win32', env: { APPDATA: 'C:\\R', LOCALAPPDATA: 'C:\\L' }, home: 'C:\\Users\\u' });
    expect([win.config, win.data].join('|')).toMatch(/R.*app\|.*L.*app/);
    for (const bad of ['', '../x', 'a/b', 'a\\b', '..', '.hidden', 'a\nb']) expect(() => appDirs(bad), bad).toThrow(/アプリ名/);
  });
});

describe('atomicWriteFile と createSettingsStore', () => {
  const opts = (extra = {}) => ({ path: join(dir, 'cfg', 'settings.json'), version: 1, defaults: { theme: 'light', size: 12 }, ...extra });
  it('原子的な書き込み: 一時ファイルが残らず、権限は 0600、同時の書き込みでも壊れない', async () => {
    const p = join(dir, 'x', 'f.txt');
    await Promise.all(Array.from({ length: 30 }, (_, i) => atomicWriteFile(p, `value-${i}`.repeat(1000))));
    const text = await readFile(p, 'utf8');
    expect(text).toMatch(/^(value-\d+)+$/);
    expect(new Set(text.match(/value-\d+/g)).size).toBe(1); // 別々の書き込みが混ざらない
    expect(await readdir(join(dir, 'x'))).toEqual(['f.txt']);
    if (process.platform !== 'win32') expect((await stat(p)).mode & 0o777).toBe(0o600);
  });
  it('ファイルがなければ既定値（呼び出し側が変更しても既定値は汚れない）。保存して読み戻せる', async () => {
    const s = createSettingsStore(opts());
    const { value, warnings } = await s.load();
    expect([value, warnings]).toEqual([{ theme: 'light', size: 12 }, []]);
    value.theme = 'MUTATED';
    expect((await s.load()).value.theme).toBe('light');
    await s.save({ theme: 'dark', size: 16 });
    expect((await createSettingsStore(opts()).load()).value).toEqual({ theme: 'dark', size: 16 });
    expect(JSON.parse(await readFile(opts().path, 'utf8'))).toEqual({ version: 1, data: { theme: 'dark', size: 16 } });
  });
  it('update は直列に実行され、同時に呼んでも更新が失われない', async () => {
    const s = createSettingsStore({ path: join(dir, 'n.json'), version: 1, defaults: { n: 0 } });
    await Promise.all(Array.from({ length: 25 }, () => s.update((c) => ({ n: c.n + 1 }))));
    expect((await s.load()).value.n).toBe(25);
  });
  it('古い版は、元ファイルを .bak-vN に残して順に移行する。新しく増えた項目は既定値で補う', async () => {
    const p = join(dir, 'm.json');
    await writeFile(p, JSON.stringify({ version: 1, data: { size: 20 } }));
    const s = createSettingsStore({ path: p, version: 3, defaults: { fontSize: 14, theme: 'light', lang: 'ja' }, migrations: { 1: (o) => ({ fontSize: o.size }), 2: (o) => ({ ...o, theme: 'dark' }) } });
    const r = await s.load();
    expect(r.value).toEqual({ fontSize: 20, theme: 'dark', lang: 'ja' });
    expect(r.warnings[0]).toMatch(/版 1 から 3/);
    expect(JSON.parse(await readFile(`${p}.bak-v1`, 'utf8')).data).toEqual({ size: 20 });
    expect(JSON.parse(await readFile(p, 'utf8')).version).toBe(3);
    expect((await s.load()).warnings).toEqual([]); // 2 回目は移行しない
  });
  it('移行が定義されていない・失敗する場合は、元のファイルを残してエラー。新しすぎる版は読まない', async () => {
    const p = join(dir, 'm2.json');
    await writeFile(p, JSON.stringify({ version: 1, data: { a: 1 } }));
    await expect(createSettingsStore({ path: p, version: 2, defaults: {} }).load()).rejects.toThrow(/移行が定義されていません/);
    await expect(createSettingsStore({ path: p, version: 2, defaults: {}, migrations: { 1: () => { throw new Error('boom'); } } }).load()).rejects.toThrow(/boom/);
    expect(JSON.parse(await readFile(p, 'utf8')).version).toBe(1); // 失敗しても元のまま
    await writeFile(p, JSON.stringify({ version: 9, data: {} }));
    await expect(createSettingsStore({ path: p, version: 2, defaults: {} }).load()).rejects.toThrow(/新しい/);
    expect(JSON.parse(await readFile(p, 'utf8')).version).toBe(9); // 新しい版のファイルは書き換えない
  });
  it('壊れた・形式違い・検証に失敗したファイルは、退避して既定値で起動する（データを消さない）', async () => {
    const p = join(dir, 'bad.json');
    for (const [i, content] of ['{ not json', '[]', '{"version":"1","data":{}}', '{"version":1,"data":null}', JSON.stringify({ version: 1, data: { size: -5 } })].entries()) {
      await writeFile(p, content);
      const s = createSettingsStore({ path: p, version: 1, defaults: { size: 12 }, validate: (v) => (v.size < 0 ? 'size は 0 以上' : null), now: () => 1000 + i });
      const r = await s.load();
      expect(r.value).toEqual({ size: 12 });
      expect(r.warnings[0]).toMatch(/退避/);
      expect(await readFile(`${p}.corrupt-${1000 + i}`, 'utf8')).toBe(content);
    }
    await expect(createSettingsStore({ path: p, version: 1, defaults: { size: 1 }, validate: () => 'ng' }).save({ size: 1 })).rejects.toThrow(/保存できない/);
    expect(() => createSettingsStore({ path: p, version: 0, defaults: {} })).toThrow(/version/);
  });
});

describe('acquireInstanceLock', () => {
  it('2 つ目は取れず、解除すれば取れる。release は何度呼んでもよい', async () => {
    const p = join(dir, 'l', 'app.lock');
    const a = await acquireInstanceLock(p);
    expect(a.acquired).toBe(true);
    const b = await acquireInstanceLock(p, { pid: process.pid + 1, alive: () => true });
    expect([b.acquired, b.ownerPid]).toEqual([false, process.pid]);
    await b.release(); // 取れなかった側の release はロックを消さない
    expect((await acquireInstanceLock(p, { pid: process.pid + 2, alive: () => true })).acquired).toBe(false);
    await a.release();
    await a.release();
    const c = await acquireInstanceLock(p, { pid: process.pid + 3 });
    expect(c.acquired).toBe(true);
    await c.release();
  });
  it('落ちたプロセス・壊れた中身・空のロックは引き継ぐ。引き継がれたあとの古い release は新しいロックを消さない', async () => {
    const p = join(dir, 'app.lock');
    await writeFile(p, '999999');
    expect((await acquireInstanceLock(p, { pid: 5, alive: () => false })).acquired).toBe(true);
    for (const junk of ['', 'abc', '-3', '1.5']) {
      await writeFile(p, junk);
      const l = await acquireInstanceLock(p, { pid: 7, alive: () => true });
      expect(l.acquired, JSON.stringify(junk)).toBe(true);
      await l.release();
    }
    await writeFile(p, '100');
    const old = await acquireInstanceLock(p, { pid: 100, alive: () => true }); // 自分自身の前回分
    expect(old.acquired).toBe(true);
    await writeFile(p, '200'); // 別のプロセスが引き継いだ
    await old.release();
    expect((await readFile(p, 'utf8')).trim()).toBe('200');
  });
  it('実際に複数のプロセスから同時に取りにいっても、取れるのは 1 つだけ', async () => {
    const p = join(dir, 'race.lock');
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => acquireInstanceLock(p, { pid: 1_000_000 + i, alive: () => true })));
    expect(results.filter((r) => r.acquired)).toHaveLength(1);
  });
  it('実際の子プロセスの生死で判定する', async () => {
    const p = join(dir, 'real.lock');
    const child = spawn(process.execPath, ['-e', 'setTimeout(()=>{},30000)']);
    await writeFile(p, String(child.pid));
    const held = await acquireInstanceLock(p);
    expect([held.acquired, held.ownerPid]).toEqual([false, child.pid]);
    child.kill('SIGKILL');
    await new Promise((r) => child.once('exit', r));
    expect((await acquireInstanceLock(p)).acquired).toBe(true);
  });
});

describe('createRotatingLogger', () => {
  const rows = async (p: string) => (await readFile(p, 'utf8')).trim().split('\n').map((l) => JSON.parse(l));
  it('JSON Lines で書く。レベルの絞り込み・秘密のキーを伏せる（入れ子・配列・Error）・改行を含むメッセージでも 1 行', async () => {
    const p = join(dir, 'logs', 'app.log');
    const log = createRotatingLogger({ path: p, level: 'info', now: () => new Date('2026-01-02T03:04:05Z'), redactKeys: ['ssn'] });
    log.debug('見えない');
    log.info('開始\nFAKE {"level":"error"}', { user: 'a', password: 'pw', nested: { Token: 't', ssn: '1', list: [{ apiKey: 'k', ok: 1 }] }, err: new Error('oops') });
    log.error('失敗');
    await log.flush();
    const r = await rows(p);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ time: '2026-01-02T03:04:05.000Z', level: 'info', message: '開始\nFAKE {"level":"error"}' });
    expect(r[0].fields).toMatchObject({ user: 'a', password: '[伏せました]', nested: { Token: '[伏せました]', ssn: '[伏せました]', list: [{ apiKey: '[伏せました]', ok: 1 }] }, err: { name: 'Error', message: 'oops' } });
    expect(JSON.stringify(r)).not.toContain('"pw"');
    expect((await readFile(p, 'utf8')).split('\n').filter(Boolean)).toHaveLength(2);
  });
  it('循環参照や BigInt でも落ちない。ログの失敗（書けない場所）でも例外を投げない', async () => {
    const p = join(dir, 'c.log');
    const log = createRotatingLogger({ path: p });
    const a: Record<string, unknown> = {};
    a.self = a;
    log.info('循環', a);
    log.info('bigint', { n: 10n });
    await log.flush();
    expect((await rows(p)).map((r) => r.message)).toEqual(['循環', 'bigint']);
    await writeFile(join(dir, 'file'), 'x');
    const bad = createRotatingLogger({ path: join(dir, 'file', 'sub', 'a.log') }); // 親がファイル
    bad.info('x');
    await expect(bad.flush()).resolves.toBeUndefined();
  });
  it('上限を超えると app.log → .1 → .2 と繰り下げ、maxFiles を超えた古いものを消す。1 件も失われない', async () => {
    const p = join(dir, 'r', 'app.log');
    const log = createRotatingLogger({ path: p, maxBytes: 300, maxFiles: 3 });
    for (let i = 0; i < 40; i++) log.info(`message-${String(i).padStart(3, '0')}`);
    await log.flush();
    const files = await listLogFiles(p);
    expect(files.map((f) => f.slice(p.length))).toEqual(['', '.1', '.2', '.3']);
    for (const f of files) expect((await stat(f)).size).toBeLessThanOrEqual(300);
    const all = (await Promise.all(files.reverse().map(rows))).flat().map((r) => r.message);
    expect(all.at(-1)).toBe('message-039'); // 新しいものほど現在のファイル側
    expect(all).toEqual([...all].sort()); // 順序が保たれる
    expect(new Set(all).size).toBe(all.length); // 重複がない
    expect(all.length).toBeGreaterThan(5);
    expect(await readdir(join(dir, 'r'))).toHaveLength(4);
  });
  it('maxFiles: 0 は世代を残さない。再起動しても既存のサイズから続ける。1 件が上限より大きくても書く', async () => {
    const p = join(dir, 'z.log');
    const a = createRotatingLogger({ path: p, maxBytes: 200, maxFiles: 0 });
    for (let i = 0; i < 20; i++) a.info(`m${i}`);
    await a.flush();
    expect(await listLogFiles(p)).toEqual([p]);
    expect((await stat(p)).size).toBeLessThanOrEqual(200);
    const b = createRotatingLogger({ path: p, maxBytes: 200, maxFiles: 1 }); // 再起動
    for (let i = 0; i < 10; i++) b.info(`n${i}`);
    await b.flush();
    expect((await listLogFiles(p)).length).toBe(2);
    const big = createRotatingLogger({ path: join(dir, 'big.log'), maxBytes: 50 });
    big.info('x'.repeat(500));
    await big.flush();
    expect((await rows(join(dir, 'big.log')))[0].message).toHaveLength(500);
  });
});

describe('installCrashReporter', () => {
  const make = (extra: object = {}) => {
    const target = new EventEmitter() as unknown as NodeJS.Process;
    const exits: number[] = [];
    const reported: string[] = [];
    const r = installCrashReporter({ dir: join(dir, 'crashes'), app: { name: 'app', version: '1.2.3' }, target, exitFn: (c) => exits.push(c), onReport: (rep, f) => { reported.push(f); void rep; }, ...extra });
    return { target, exits, reported, ...r };
  };
  const files = async () => (await readdir(join(dir, 'crashes'))).sort();
  it('未処理の例外と Promise の拒否をファイルに残してから終了コード 1。ホームのパスは ~ に置き換える', async () => {
    const m = make();
    const err = new Error(`failed at ${process.env.HOME ?? '/root'}/secret/project`);
    (m.target as unknown as EventEmitter).emit('uncaughtException', err);
    await new Promise((r) => setTimeout(r, 100));
    expect(m.exits).toEqual([1]);
    const [f] = await files();
    const rec = JSON.parse(await readFile(join(dir, 'crashes', f!), 'utf8'));
    expect(rec).toMatchObject({ kind: 'uncaughtException', name: 'Error', app: { name: 'app', version: '1.2.3' }, runtime: { node: process.versions.node } });
    expect(JSON.stringify(rec)).not.toContain(process.env.HOME ?? '/root/');
    expect(m.reported).toHaveLength(1);
    const m2 = make();
    (m2.target as unknown as EventEmitter).emit('unhandledRejection', 'plain string reason');
    await new Promise((r) => setTimeout(r, 100));
    const recs = await Promise.all((await files()).map(async (n) => JSON.parse(await readFile(join(dir, 'crashes', n), 'utf8'))));
    expect(recs.map((r) => r.kind).sort()).toEqual(['uncaughtException', 'unhandledRejection']);
    expect(recs.find((r) => r.kind === 'unhandledRejection').message).toBe('plain string reason');
  });
  it('環境変数・引数は含まない。exit: false なら終了しない。古いレポートは keep 件だけ残す。uninstall で解除', async () => {
    process.env.CRASH_TEST_SECRET = 'super-secret-value';
    const m = make({ exit: false, keep: 3 });
    for (let i = 0; i < 6; i++) {
      (m.target as unknown as EventEmitter).emit('uncaughtException', new Error(`e${i}`));
      await new Promise((r) => setTimeout(r, 30));
    }
    expect(m.exits).toEqual([]);
    const names = await files();
    expect(names).toHaveLength(3);
    for (const n of names) expect(await readFile(join(dir, 'crashes', n), 'utf8')).not.toContain('super-secret-value');
    m.uninstall();
    (m.target as unknown as EventEmitter).emit('uncaughtException', new Error('after'));
    await new Promise((r) => setTimeout(r, 50));
    expect(await files()).toEqual(names);
    delete process.env.CRASH_TEST_SECRET;
  });
  it('レポートの保存に失敗しても終了処理は続く。循環した値・undefined を投げられても落ちない', async () => {
    await writeFile(join(dir, 'crashes'), 'file'); // dir がファイル → 保存できない
    const m = make();
    (m.target as unknown as EventEmitter).emit('uncaughtException', new Error('x'));
    await new Promise((r) => setTimeout(r, 100));
    expect(m.exits).toEqual([1]);
    await rm(join(dir, 'crashes'));
    await mkdir(join(dir, 'crashes'));
    const m2 = make({ exit: false });
    const circ: Record<string, unknown> = {};
    circ.self = circ;
    for (const v of [undefined, null, circ, 42, 10n, { toString() { throw new Error('bad'); } }, Object.create(null)]) expect(await m2.report('uncaughtException', v)).toMatch(/crash-/);
  });
});
