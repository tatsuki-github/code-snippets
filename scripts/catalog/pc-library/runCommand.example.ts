import { ffmpegThumbnail, magickResize, notifyDesktop, rsyncCommand, runCommand, sshCommand } from './runCommand';

// 1) そのまま実行: 値に空白・引用符・; $() があっても、1 つの引数として渡る（シェルを使わない）
const r = await runCommand('git', ['log', '--oneline', '-n', '5'], { cwd: '.', timeoutMs: 10_000 });
console.log(r.ok ? r.stdout : `失敗: code=${r.code} ${r.error ?? r.stderr}`);

// 2) 引数ビルダー（検査つき）+ 実行。動画のサムネイル → 画像の縮小
const thumb = ffmpegThumbnail({ input: 'movie.mp4', output: 'thumb.png', atSec: 3, width: 480 });
const t = await runCommand(thumb.file, thumb.args, { timeoutMs: 60_000 });
if (!t.ok) throw new Error(`ffmpeg: ${t.stderr}`);
const small = magickResize({ input: 'thumb.png', output: 'thumb-small.jpg', maxWidth: 200, quality: 80, binary: 'convert' });
await runCommand(small.file, small.args);

// 3) リモート: ssh はパスワード入力をせず（BatchMode）ホスト鍵を確認する。command は引数の配列で、安全に引用される
const ls = sshCommand({ host: 'server.example.com', user: 'deploy', command: ['ls', '-l', '/var/log/my app'], identityFile: '~/.ssh/id_ed25519' });
// rsync は既定で dry-run。--delete は delete: true のときだけ
const sync = rsyncCommand({ src: './dist/', dest: 'deploy@server.example.com:/srv/app/', exclude: ['*.map'], delete: false });
console.log(ls.file, ls.args.join(' '), '\n', sync.file, sync.args.join(' '));

// 4) 長い処理が終わったら通知（Linux: notify-send / macOS: osascript / Windows: PowerShell）
const n = notifyDesktop({ title: '変換が終わりました', message: `${thumb.args.at(-1)} を作成` });
await runCommand(n.file, n.args, { timeoutMs: 10_000 });
