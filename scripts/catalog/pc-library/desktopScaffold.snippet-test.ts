import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { ScaffoldError, escapeHtml, generateScaffold, type ScaffoldKind, type ScaffoldOptions } from './desktopScaffold';

const KINDS: ScaffoldKind[] = ['electron', 'browser-extension', 'vscode-extension'];
const gen = (kind: ScaffoldKind, extra: Partial<ScaffoldOptions> = {}) => generateScaffold({ kind, name: 'my-app', displayName: 'My App', description: 'desc', ...extra });

/** 生成した CommonJS の JS を、偽のモジュール（electron・vscode）つきで実行する。 */
const runModule = (code: string, mocks: Record<string, unknown>, globals: Record<string, unknown> = {}) => {
  const module = { exports: {} as Record<string, unknown> };
  const req = (id: string) => {
    if (id in mocks) return mocks[id];
    return createRequire(import.meta.url)(id);
  };
  vm.runInNewContext(code, { module, exports: module.exports, require: req, __dirname: '/app/src', process: { platform: 'linux' }, console, URL, decodeURIComponent, ...globals });
  return module.exports;
};

describe('共通', () => {
  it('どの種類も、JSON は正しく、JS は構文エラーがなく、パスは相対で外へ出ない', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'scaf-'));
    try {
      for (const kind of KINDS) {
        const files = gen(kind, kind === 'browser-extension' ? { hostPermissions: ['https://example.com/*'] } : {});
        expect(Object.keys(files).length, kind).toBeGreaterThanOrEqual(4);
        for (const [p, c] of Object.entries(files)) {
          expect(p, p).not.toMatch(/^\/|\.\.|\\|^[A-Za-z]:/);
          expect(typeof c).toBe('string');
          if (p.endsWith('.json')) expect(() => JSON.parse(c), `${kind}:${p}`).not.toThrow();
          if (p.endsWith('.js')) {
            const f = join(dir, `${kind}-${p.replace(/\//g, '_')}`);
            await writeFile(f, c);
            const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
            expect(r.status, `${kind}:${p}\n${r.stderr}`).toBe(0);
          }
        }
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  it('名前・版・種類の検証', () => {
    for (const bad of ['', 'A', 'a b', 'a/b', '../x', '-a', 'a'.repeat(52), 'a"b', 'あ', 'a\nb']) expect(() => gen('electron', { name: bad }), bad).toThrow(ScaffoldError);
    expect(() => gen('electron', { name: 'a'.repeat(51) })).not.toThrow();
    for (const bad of ['1', '1.0', 'v1.0.0', '1.0.0-beta', '1.0.0; rm', '']) expect(() => gen('electron', { version: bad }), bad).toThrow(/version/);
    expect(() => generateScaffold({ kind: 'nope' as ScaffoldKind, name: 'a' })).toThrow(/未対応/);
  });
  it('表示名・説明の注入（HTML・JSON・JS 文字列）に耐える。制御文字は空白にして、長さを制限する', () => {
    const evil = `</title><script>alert(1)</script>"';\n\u0000\u2028`;
    const e = gen('electron', { displayName: evil, description: evil });
    expect(e['src/index.html']).not.toContain('<script>alert');
    expect(e['src/index.html']).toContain('&lt;script&gt;');
    expect(e['src/index.html'].match(/<script/g)).toHaveLength(1); // 自分の renderer.js の 1 つだけ
    expect(() => JSON.parse(e['package.json'])).not.toThrow();
    const v = gen('vscode-extension', { displayName: evil, commandTitle: evil });
    expect(() => JSON.parse(v['package.json'])).not.toThrow();
    expect(spawnSync(process.execPath, ['--check', '-'], { input: v['extension.js'] }).status).toBe(0);
    const b = gen('browser-extension', { displayName: 'x'.repeat(500), description: 'y'.repeat(500) });
    const m = JSON.parse(b['manifest.json']);
    expect(m.name.length).toBeLessThanOrEqual(45);
    expect(m.description.length).toBeLessThanOrEqual(132);
    expect(escapeHtml(`<a href="x" onclick='y'>&`)).toBe('&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;');
  });
});

describe('Electron', () => {
  const files = gen('electron');
  it('main.js を偽の electron で実行し、安全な webPreferences・CSP・権限の拒否・単一起動・IPC の呼び出し元の検証を確かめる', async () => {
    const created: any[] = [];
    const handlers: Record<string, (...a: any[]) => any> = {};
    const appOn: Record<string, () => void> = {};
    let headersCb: ((d: any, cb: (r: any) => void) => void) | undefined;
    let permission: ((wc: unknown, p: string, cb: (ok: boolean) => void) => void) | undefined;
    let quit = 0;
    let ready!: () => void;
    const whenReady = new Promise<void>((r) => { ready = r; });
    class BrowserWindow {
      static getAllWindows() { return created; }
      opts: any; nav: Record<string, any> = {}; opener: any; loaded = '';
      webContents = { on: (ev: string, fn: any) => { this.nav[ev] = fn; }, setWindowOpenHandler: (fn: any) => { this.opener = fn; } };
      constructor(opts: any) { this.opts = opts; created.push(this); }
      loadFile(f: string) { this.loaded = f; }
      isMinimized() { return false; } focus() {} restore() {}
    }
    const opened: string[] = [];
    const electron = {
      app: { requestSingleInstanceLock: () => false, quit: () => { quit++; }, whenReady: () => whenReady, on: (e: string, fn: () => void) => { appOn[e] = fn; }, getVersion: () => '1.2.3' },
      BrowserWindow, ipcMain: { handle: (ch: string, fn: any) => { handlers[ch] = fn; } },
      session: { defaultSession: { webRequest: { onHeadersReceived: (fn: any) => { headersCb = fn; } }, setPermissionRequestHandler: (fn: any) => { permission = fn; } } },
      shell: { openExternal: (u: string) => { opened.push(u); } },
    };
    runModule(files['src/main.js'], { electron, 'node:path': { join: (...p: string[]) => p.join('/') } });
    expect(quit).toBe(1); // 2 つ目の起動は終了する
    ready();
    await whenReady;
    await new Promise((r) => setImmediate(r));
    expect(created).toHaveLength(1);
    const w = created[0];
    expect(w.opts.webPreferences).toMatchObject({ contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, allowRunningInsecureContent: false });
    expect(w.opts.webPreferences.preload).toContain('preload.js');
    // 画面遷移: 自分のページだけ許可
    const nav = (url: string) => { let prevented = false; w.nav['will-navigate']({ preventDefault: () => { prevented = true; } }, url); return prevented; };
    expect(nav('https://evil.example/')).toBe(true);
    expect(nav('file:///etc/passwd')).toBe(true);
    expect(nav('file:///app/src/index.html')).toBe(false);
    expect(nav('not a url')).toBe(true);
    // 新しいウィンドウ: すべて拒否。https は既定のブラウザへ、それ以外（file: javascript:）は何もしない
    expect(w.opener({ url: 'https://example.com/' })).toEqual({ action: 'deny' });
    w.opener({ url: 'javascript:alert(1)' });
    w.opener({ url: 'file:///etc/passwd' });
    w.opener({ url: 'http://insecure.example/' });
    expect(opened).toEqual(['https://example.com/']);
    // CSP ヘッダー・権限の拒否
    let res: any;
    headersCb!({ responseHeaders: { 'X-A': ['1'] } }, (r) => { res = r; });
    expect(res.responseHeaders['Content-Security-Policy'][0]).toMatch(/default-src 'self'.*object-src 'none'/);
    expect(res.responseHeaders['X-A']).toEqual(['1']);
    let allowed: boolean | undefined;
    permission!({}, 'media', (ok) => { allowed = ok; });
    expect(allowed).toBe(false);
    // IPC: 呼び出し元の検証
    expect(handlers['app:get-version']({ senderFrame: { url: 'file:///app/src/index.html' } })).toBe('1.2.3');
    for (const ev of [{ senderFrame: { url: 'https://evil.example/src/index.html' } }, { senderFrame: { url: 'file:///other.html' } }, { senderFrame: null }, {}]) expect(() => handlers['app:get-version'](ev)).toThrow(/許可されていない/);
  });
  it('preload は用途を絞った関数だけを公開し、ipcRenderer を渡さない。画面側に inline script・innerHTML がない', () => {
    const exposed: Record<string, any> = {};
    const invoked: string[] = [];
    runModule(files['src/preload.js'], { electron: { contextBridge: { exposeInMainWorld: (k: string, v: unknown) => { exposed[k] = v; } }, ipcRenderer: { invoke: (c: string) => { invoked.push(c); return Promise.resolve('x'); }, on() {}, send() {} } } });
    expect(Object.keys(exposed)).toEqual(['api']);
    expect(Object.keys(exposed.api)).toEqual(['getVersion']);
    exposed.api.getVersion();
    expect(invoked).toEqual(['app:get-version']);
    const html = files['src/index.html'];
    expect(html).toMatch(/Content-Security-Policy.*default-src 'self'/);
    expect(html).not.toMatch(/\son\w+=|javascript:|<script>[^<]/i);
    expect(files['src/renderer.js']).not.toMatch(/innerHTML|eval\(|new Function/);
    expect(JSON.parse(files['package.json'])).toMatchObject({ main: 'src/main.js', scripts: { start: 'electron .' } });
    for (const f of ['src/main.js', 'src/preload.js', 'src/index.html', 'src/renderer.js', 'src/style.css']) expect(files[f], f).toBeTruthy();
  });
});

describe('ブラウザ拡張（Manifest V3）', () => {
  it('最小の権限。サイトの指定は検証し、広い指定は明示したときだけ。CSP は自分のスクリプトのみ', () => {
    const m = JSON.parse(gen('browser-extension')['manifest.json']);
    expect(m).toMatchObject({ manifest_version: 3, permissions: ['storage'], background: { service_worker: 'background.js' } });
    expect(m.host_permissions).toBeUndefined();
    expect(m.content_security_policy.extension_pages).toBe("script-src 'self'; object-src 'self'");
    expect(JSON.stringify(m)).not.toMatch(/unsafe-eval|unsafe-inline|<all_urls>/);
    const f = gen('browser-extension', { hostPermissions: ['https://example.com/*', 'https://*.example.org/path/*'] });
    const m2 = JSON.parse(f['manifest.json']);
    expect(m2.host_permissions).toEqual(['https://example.com/*', 'https://*.example.org/path/*']);
    expect(m2.content_scripts[0].matches).toEqual(m2.host_permissions);
    expect(f['content.js']).toBeTruthy();
    expect(gen('browser-extension')['content.js']).toBeUndefined();
    for (const broad of ['<all_urls>', '*://*/*', 'https://*/*', 'file:///*']) {
      expect(() => gen('browser-extension', { hostPermissions: [broad] }), broad).toThrow(/allowBroadHosts/);
      expect(() => gen('browser-extension', { hostPermissions: [broad], allowBroadHosts: true }), broad).not.toThrow();
    }
    for (const bad of ['example.com', 'https://example.com', 'ftp://example.com/*', 'https://exa mple.com/*', 'https://a.com/"x', 'javascript:alert(1)', 'https://a.com/*<']) expect(() => gen('browser-extension', { hostPermissions: [bad] }), bad).toThrow(/正しくありません/);
  });
  it('background は自分の拡張からのメッセージだけに応答する（偽の chrome で実行）', () => {
    const files = gen('browser-extension');
    let onMessage!: (m: unknown, s: { id: string }, send: (r: unknown) => void) => boolean;
    const chrome = { runtime: { id: 'me', onInstalled: { addListener: (f: () => void) => f() }, onMessage: { addListener: (f: typeof onMessage) => { onMessage = f; } } }, storage: { local: { set: () => {} } } };
    runModule(files['background.js'], {}, { chrome });
    const ask = (msg: unknown, id: string) => { let r: unknown; onMessage(msg, { id }, (x) => { r = x; }); return r; };
    expect(ask({ type: 'ping' }, 'me')).toEqual({ ok: true });
    expect(ask({ type: 'ping' }, 'other')).toBeUndefined();
    expect(ask({ type: 'unknown' }, 'me')).toBeUndefined();
    expect(ask(null, 'me')).toBeUndefined();
    expect(files['popup.js']).not.toMatch(/innerHTML/);
  });
});

describe('VS Code 拡張', () => {
  it('package.json の main・コマンドが extension.js と一致し、偽の vscode でコマンドが登録・実行される', () => {
    const files = gen('vscode-extension', { commandTitle: 'Say "Hello"' });
    const pkg = JSON.parse(files['package.json']);
    expect(pkg.main).toBe('./extension.js');
    expect(pkg.contributes.commands).toEqual([{ command: 'my-app.hello', title: 'Say "Hello"' }]);
    expect(pkg.capabilities.untrustedWorkspaces.supported).toBe(false);
    const registered: Record<string, () => void> = {};
    const messages: string[] = [];
    const vscode = { commands: { registerCommand: (id: string, fn: () => void) => { registered[id] = fn; return { dispose() {} }; } }, window: { showInformationMessage: (m: string) => { messages.push(m); } } };
    const ext = runModule(files['extension.js'], { vscode }) as { activate: (c: { subscriptions: unknown[] }) => void; deactivate: () => void };
    const ctx = { subscriptions: [] as unknown[] };
    ext.activate(ctx);
    expect(Object.keys(registered)).toEqual([pkg.contributes.commands[0].command]);
    expect(ctx.subscriptions).toHaveLength(1);
    registered['my-app.hello']!();
    expect(messages).toEqual(['My App']);
    expect(() => ext.deactivate()).not.toThrow();
  });
});
