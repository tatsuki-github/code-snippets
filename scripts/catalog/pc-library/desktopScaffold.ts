// デスクトップアプリ・ブラウザ拡張・VS Code 拡張の雛形を、安全な既定値つきで生成する（ファイルの一覧 = パス → 中身）。

export type ScaffoldKind = 'electron' | 'browser-extension' | 'vscode-extension';
export interface ScaffoldOptions {
  kind: ScaffoldKind;
  /** パッケージ名（小文字の英数字とハイフン、51 文字まで）。 */
  name: string;
  displayName?: string;
  description?: string;
  version?: string;
  /** ブラウザ拡張: 内容スクリプトを動かす・アクセスするサイト（例 'https://example.com/*'）。`<all_urls>` などの広い指定は allowBroadHosts が必要。 */
  hostPermissions?: string[];
  allowBroadHosts?: boolean;
  /** VS Code 拡張: コマンドの表示名。 */
  commandTitle?: string;
}
export type ScaffoldFiles = Record<string, string>;
export class ScaffoldError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScaffoldError';
  }
}

const NAME = /^[a-z0-9][a-z0-9-]{0,50}$/;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const clean = (s: string | undefined, fallback: string, max: number): string => {
  const v = (s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return v || fallback;
};
export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const json = (v: unknown): string => JSON.stringify(v, null, 2) + '\n';
const BROAD = /^(<all_urls>|\*:\/\/\*\/\*|https?:\/\/\*\/\*|file:\/\/\/\*|\*:\/\/\*\.\*\/\*)$/;
const MATCH_PATTERN = /^(https?|\*):\/\/(\*|\*\.[A-Za-z0-9.-]+|[A-Za-z0-9.-]+)\/[^\s"'<>\\]*$/;

const electron = (o: Required<Pick<ScaffoldOptions, 'name' | 'version'>> & { displayName: string; description: string }): ScaffoldFiles => ({
  'package.json': json({ name: o.name, version: o.version, description: o.description, main: 'src/main.js', private: true, scripts: { start: 'electron .' }, devDependencies: { electron: '^33.2.0' } }),
  '.gitignore': 'node_modules/\ndist/\nout/\n',
  'src/main.js': `'use strict';
const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const path = require('node:path');

// 二重起動を防ぐ（2 つ目を起動したら、1 つ目のウィンドウを前に出す）
if (!app.requestSingleInstanceLock()) app.quit();

const INDEX = path.join(__dirname, 'index.html');
const isOurPage = (url) => {
  try {
    return new URL(url).protocol === 'file:' && decodeURIComponent(new URL(url).pathname).endsWith('/src/index.html');
  } catch {
    return false;
  }
};

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 900,
    height: 640,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, // 画面側のコードから Electron / Node の内部に触れさせない
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  // 画面遷移と新しいウィンドウは、自分のページ以外は開かせない。外部の URL は既定のブラウザで開く
  win.webContents.on('will-navigate', (event, url) => {
    if (!isOurPage(url)) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\\/\\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.loadFile(INDEX);
}

app.whenReady().then(() => {
  // 読み込めるものを自分のファイルだけに絞り（CSP）、カメラ・位置情報などの権限はすべて拒否する
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': ["default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'"] } });
  });
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

  // IPC: 呼び出し元が自分のページであることを必ず確かめ、引数も検証する
  ipcMain.handle('app:get-version', (event) => {
    if (!event.senderFrame || !isOurPage(event.senderFrame.url)) throw new Error('許可されていない呼び出し元です');
    return app.getVersion();
  });
  createWindow();
});
app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
`,
  'src/preload.js': `'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// 画面側に渡すのは、用途を絞った関数だけ（ipcRenderer そのものは渡さない）
contextBridge.exposeInMainWorld('api', {
  getVersion: () => ipcRenderer.invoke('app:get-version'),
});
`,
  'src/index.html': `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(o.displayName)}</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<h1>${escapeHtml(o.displayName)}</h1>
<p>${escapeHtml(o.description)}</p>
<p>バージョン: <span id="version">…</span></p>
<script src="renderer.js"></script>
</body>
</html>
`,
  'src/renderer.js': `'use strict';
window.api.getVersion().then((v) => {
  document.getElementById('version').textContent = v; // textContent で入れる（HTML としては解釈されない）
});
`,
  'src/style.css': 'body { font-family: system-ui, sans-serif; margin: 2rem; }\n',
});

const browserExtension = (o: { name: string; version: string; displayName: string; description: string; hostPermissions: string[] }): ScaffoldFiles => ({
  'manifest.json': json({
    manifest_version: 3,
    name: o.displayName.slice(0, 45),
    version: o.version,
    description: o.description.slice(0, 132),
    action: { default_popup: 'popup.html', default_title: o.displayName.slice(0, 45) },
    background: { service_worker: 'background.js' },
    permissions: ['storage'], // 必要になったものだけ足す（tabs・history・cookies などは強い権限）
    ...(o.hostPermissions.length ? { host_permissions: o.hostPermissions, content_scripts: [{ matches: o.hostPermissions, js: ['content.js'], run_at: 'document_idle' }] } : {}),
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'self'" },
  }),
  'background.js': `// サービスワーカー: 状態はメモリではなく chrome.storage に置く（いつでも停止・再起動される）
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ installedAt: Date.now() });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 送信元は自分の拡張だけ。メッセージの形も確かめる
  if (sender.id !== chrome.runtime.id) return false;
  if (message && message.type === 'ping') {
    sendResponse({ ok: true });
  }
  return false;
});
`,
  'popup.html': `<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><title>${escapeHtml(o.displayName)}</title><link rel="stylesheet" href="popup.css"></head>
<body>
<h1>${escapeHtml(o.displayName)}</h1>
<p id="status">…</p>
<script src="popup.js"></script>
</body>
</html>
`,
  'popup.js': `chrome.runtime.sendMessage({ type: 'ping' }, (res) => {
  document.getElementById('status').textContent = res && res.ok ? '動作中' : '応答がありません'; // textContent で入れる
});
`,
  'popup.css': 'body { width: 240px; font-family: system-ui, sans-serif; margin: 12px; }\n',
  ...(o.hostPermissions.length ? { 'content.js': "// 指定したサイトのページで動く。ページの文字列は信頼せず、DOM へは textContent で入れる\nconsole.debug('content script loaded');\n" } : {}),
});

const vscodeExtension = (o: { name: string; version: string; displayName: string; description: string; commandTitle: string }): ScaffoldFiles => ({
  'package.json': json({
    name: o.name, displayName: o.displayName, description: o.description, version: o.version, publisher: 'your-publisher-id',
    engines: { vscode: '^1.85.0' }, categories: ['Other'], main: './extension.js',
    contributes: { commands: [{ command: `${o.name}.hello`, title: o.commandTitle }] },
    capabilities: { untrustedWorkspaces: { supported: false, description: '信頼されていないワークスペースでは動かしません' } },
  }),
  'extension.js': `const vscode = require('vscode');

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand(${JSON.stringify(`${o.name}.hello`)}, () => {
      vscode.window.showInformationMessage(${JSON.stringify(o.displayName)});
    }),
  );
}
function deactivate() {}
module.exports = { activate, deactivate };
`,
  '.vscodeignore': '.vscode/**\n.git/**\n**/*.map\n',
  'README.md': `# ${o.displayName}\n\n${o.description}\n`,
});

/** 雛形を生成する。名前・版・サイトの指定を検証し、HTML・JSON・JS 文字列へは必ずエスケープして入れる。 */
export const generateScaffold = (options: ScaffoldOptions): ScaffoldFiles => {
  if (!NAME.test(options.name ?? '')) throw new ScaffoldError(`name は小文字の英数字とハイフンで 51 文字まで: ${JSON.stringify(options.name)}`);
  const version = options.version ?? '0.1.0';
  if (!VERSION.test(version)) throw new ScaffoldError(`version は 1.2.3 の形式で: ${JSON.stringify(version)}`);
  const displayName = clean(options.displayName, options.name, 60);
  const description = clean(options.description, `${displayName}`, 200);
  switch (options.kind) {
    case 'electron':
      return electron({ name: options.name, version, displayName, description });
    case 'browser-extension': {
      const hosts = options.hostPermissions ?? [];
      for (const h of hosts) {
        if (BROAD.test(h) && !options.allowBroadHosts) throw new ScaffoldError(`すべてのサイトへのアクセスは、allowBroadHosts: true を付けたときだけ作れます: ${h}`);
        if (!BROAD.test(h) && !MATCH_PATTERN.test(h)) throw new ScaffoldError(`サイトの指定が正しくありません（例: https://example.com/*）: ${JSON.stringify(h)}`);
      }
      return browserExtension({ name: options.name, version, displayName, description, hostPermissions: hosts });
    }
    case 'vscode-extension':
      return vscodeExtension({ name: options.name, version, displayName, description, commandTitle: clean(options.commandTitle, `${displayName}: Hello`, 80) });
    default:
      throw new ScaffoldError(`未対応の種類です: ${String((options as { kind: unknown }).kind)}`);
  }
};
