import { join } from 'node:path';
import { acquireInstanceLock, appDirs, createRotatingLogger, createSettingsStore, installCrashReporter, loadLayeredConfig } from './appState';

const dirs = appDirs('my-app'); // OS ごとの正しい置き場所（~/.config/my-app, ~/Library/Application Support/my-app, %APPDATA%\my-app）

// 1) 設定: 既定値 < 設定ファイル < 環境変数 < コマンドライン。どこから来たかも分かる
const { values, sources, positionals } = await loadLayeredConfig({
  schema: {
    port: { type: 'number', default: 8080, env: 'MYAPP_PORT', min: 1, max: 65535 },
    mode: { type: 'string', default: 'dev', choices: ['dev', 'prod'], env: 'MYAPP_MODE' },
    verbose: { type: 'boolean', default: false },
    include: { type: 'string[]' }, // --include a --include b
  },
  files: [join(dirs.config, 'config.json'), './myapp.json'],
  argv: process.argv.slice(2),
});
console.log(values.port, sources.port, positionals);

// 2) 二重起動の防止（落ちたプロセスのロックは自動で引き継ぐ）
const lock = await acquireInstanceLock(join(dirs.data, 'app.lock'));
if (!lock.acquired) {
  console.error(`すでに起動しています（PID ${lock.ownerPid}）`);
  process.exit(1);
}

// 3) ユーザー設定の保存（版つき・移行・原子的な書き込み・壊れたら退避して既定値）
const settings = createSettingsStore({
  path: join(dirs.config, 'settings.json'),
  version: 2,
  defaults: { theme: 'light', fontSize: 14 },
  migrations: { 1: (old) => ({ ...old, fontSize: old.size ?? 14 }) }, // 版 1 → 2
});
const { value, warnings } = await settings.load();
warnings.forEach((w) => console.warn(w)); // 壊れた設定ファイルは既定値に戻し、理由を warnings で返す
console.log('テーマ', value.theme, '文字の大きさ', value.fontSize);
await settings.update((s) => ({ ...s, theme: 'dark' }));

// 4) ログ（5MB ごとに切り替えて 5 世代・パスワードやトークンは伏せる）と、クラッシュレポート
const logger = createRotatingLogger({ path: join(dirs.logs, 'app.log'), maxBytes: 5 * 1024 * 1024, maxFiles: 5 });
logger.info('起動しました', { port: values.port, token: 'secret-value' }); // token は [伏せました] になる
installCrashReporter({ dir: join(dirs.data, 'crashes'), app: { name: 'my-app', version: '1.0.0' }, onReport: (r) => logger.error('クラッシュ', { message: r.message }) });

process.on('SIGINT', async () => {
  await logger.flush();
  await lock.release();
  process.exit(0);
});
