import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { generateScaffold } from './desktopScaffold';

// 安全な既定値つきの雛形: electron / browser-extension（Manifest V3）/ vscode-extension
const files = generateScaffold({ kind: 'electron', name: 'my-desktop-app', displayName: 'My Desktop App', description: '最初のデスクトップアプリ' });
// ブラウザ拡張で特定のサイトだけを対象にする（"<all_urls>" は allowBroadHosts: true を付けないと作れない）
// generateScaffold({ kind: 'browser-extension', name: 'my-ext', hostPermissions: ['https://example.com/*'] });

const root = resolve('./my-desktop-app');
for (const [path, content] of Object.entries(files)) {
  const dest = resolve(join(root, path));
  if (!dest.startsWith(root + sep)) throw new Error(`外へ書き出せません: ${path}`);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, content, { flag: 'wx' }); // 既存のファイルは上書きしない
}
console.log(`${Object.keys(files).length} 個のファイルを作りました。cd my-desktop-app && npm install && npm start`);
