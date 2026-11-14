/**
 * 外部コマンド（ffmpeg・ImageMagick・pdftoppm・tesseract・ssh・rsync・OS の通知など）を安全に実行する。
 * - シェルを使わない（実行ファイルと引数の配列で渡す。空白・引用符・; | $() ` を含む値もそのまま 1 つの引数になり、注入できない）。
 * - 環境変数は許可したものだけ子プロセスへ渡す（API キーなどを漏らさない）。cwd を指定できる。
 * - タイムアウトで子プロセスの木ごと終了する（孫プロセスも）。出力は上限までで、超えたら truncated。AbortSignal で中断できる。
 * - コマンドの失敗（終了コード 0 以外・見つからない・タイムアウト）は例外にせず、RunResult で返す。引数の形が不正なときだけ CommandError。
 * 下の引数ビルダーは、各コマンドの引数を検査して作る（ハイフンで始まるパス・URL 形式・@ファイル などの危険な形式を拒否）。
 */
import { spawn, type ChildProcess } from 'node:child_process';

export class CommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommandError';
  }
}
export type RunOptions = {
  cwd?: string;
  /** 既定 60 秒。最大 1 時間。 */
  timeoutMs?: number;
  /** stdout・stderr それぞれの上限（バイト）。既定 1MB。 */
  maxOutputBytes?: number;
  /** 追加の環境変数。 */
  env?: Record<string, string>;
  /** 親から引き継ぐ環境変数の名前。既定は PATH・HOME・LANG など最小限。 */
  inheritEnv?: readonly string[];
  input?: string | Uint8Array;
  /** 実行を許す実行ファイル（渡した文字列と完全一致のものだけ）。 */
  allow?: readonly string[];
  /** 成功とみなす終了コード。既定 [0]。 */
  okCodes?: readonly number[];
  /** 終了させるときの猶予（SIGTERM から SIGKILL まで）。既定 2 秒。 */
  killGraceMs?: number;
  signal?: AbortSignal;
};
export type RunResult = {
  ok: boolean;
  code: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
  truncated: { stdout: boolean; stderr: boolean };
  timedOut: boolean;
  aborted: boolean;
  durationMs: number;
  /** 起動できなかったとき（ENOENT など）。 */
  error?: string;
};

const DEFAULT_ENV = ['PATH', 'HOME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'ComSpec', 'USERPROFILE'];
const noNul = (s: unknown, what: string) => {
  if (typeof s !== 'string' || s.includes('\0')) throw new CommandError(`${what}が不正です（文字列で、NUL を含まないこと）`);
  return s;
};

function killTree(child: ChildProcess, signal: NodeJS.Signals) {
  const pid = child.pid;
  if (!pid) return;
  try {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else process.kill(-pid, signal); // 別のプロセスグループで起動しているので、木ごと
  } catch {
    try {
      child.kill(signal);
    } catch {
      /* すでに終了 */
    }
  }
}

export async function runCommand(file: string, args: readonly string[] = [], options: RunOptions = {}): Promise<RunResult> {
  noNul(file, '実行ファイル');
  if (!file.trim() || /[\r\n]/.test(file)) throw new CommandError('実行ファイルの指定が不正です');
  if (!Array.isArray(args)) throw new CommandError('引数は文字列の配列で渡してください');
  const argv = args.map((a, i) => noNul(a, `引数 ${i + 1}`));
  if (options.allow && !options.allow.includes(file)) throw new CommandError(`許可されていない実行ファイルです: ${file}`);
  if (process.platform === 'win32' && /\.(bat|cmd)$/i.test(file)) throw new CommandError('.bat / .cmd はシェルを通さずに実行できません（実行ファイルを直接指定してください）');
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 60_000, 1), 3_600_000);
  const cap = options.maxOutputBytes ?? 1_000_000;
  const env: Record<string, string> = {};
  for (const name of options.inheritEnv ?? DEFAULT_ENV) if (process.env[name] !== undefined) env[name] = process.env[name]!;
  for (const [k, v] of Object.entries(options.env ?? {})) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) throw new CommandError(`環境変数の名前が不正です: ${k}`);
    env[k] = noNul(v, `環境変数 ${k}`);
  }
  const started = Date.now();
  return new Promise<RunResult>((resolve) => {
    const result: RunResult = { ok: false, code: null, signal: null, stdout: '', stderr: '', truncated: { stdout: false, stderr: false }, timedOut: false, aborted: false, durationMs: 0 };
    let child: ChildProcess;
    try {
      child = spawn(file, argv, { cwd: options.cwd, env, shell: false, detached: process.platform !== 'win32', windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      resolve({ ...result, error: (e as Error).message, durationMs: Date.now() - started });
      return;
    }
    const chunks = { stdout: [] as Buffer[], stderr: [] as Buffer[] };
    const sizes = { stdout: 0, stderr: 0 };
    const collect = (name: 'stdout' | 'stderr') => (chunk: Buffer) => {
      const room = cap - sizes[name];
      if (room <= 0) return void (result.truncated[name] = true);
      chunks[name].push(chunk.length > room ? chunk.subarray(0, room) : chunk);
      sizes[name] += Math.min(chunk.length, room);
      if (chunk.length > room) result.truncated[name] = true;
    };
    child.stdout!.on('data', collect('stdout'));
    child.stderr!.on('data', collect('stderr'));
    let done = false;
    let graceTimer: NodeJS.Timeout | undefined;
    const stop = () => {
      killTree(child, 'SIGTERM');
      graceTimer = setTimeout(() => killTree(child, 'SIGKILL'), options.killGraceMs ?? 2000);
    };
    const timer = setTimeout(() => {
      result.timedOut = true;
      stop();
    }, timeoutMs);
    const onAbort = () => {
      result.aborted = true;
      stop();
    };
    if (options.signal?.aborted) onAbort();
    else options.signal?.addEventListener('abort', onAbort, { once: true });
    const finish = (code: number | null, signal: NodeJS.Signals | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(graceTimer);
      options.signal?.removeEventListener('abort', onAbort);
      const decode = (b: Buffer[]) => new TextDecoder('utf-8').decode(Buffer.concat(b)); // チャンクの切れ目で文字が壊れないよう、最後にまとめて変換する
      killTree(child, 'SIGKILL'); // 孫プロセスが残っていたら片付ける
      resolve({ ...result, stdout: decode(chunks.stdout), stderr: decode(chunks.stderr), code, signal, ok: code !== null && !result.timedOut && !result.aborted && (options.okCodes ?? [0]).includes(code), durationMs: Date.now() - started });
    };
    child.on('error', (e) => {
      result.error = e.message;
      finish(null, null);
    });
    child.on('close', finish);
    child.stdin!.on('error', () => {}); // 子が先に終了して stdin が閉じても落ちない
    child.stdin!.end(options.input === undefined ? undefined : typeof options.input === 'string' ? Buffer.from(options.input) : Buffer.from(options.input));
  });
}

// ---- 引数の検査と、各コマンドの引数ビルダー
/** POSIX シェル用の引用（ssh のリモートコマンドなど、相手がシェルで解釈する文字列を作るときだけ使う）。 */
export function shellQuote(s: string): string {
  noNul(s, '値');
  return /^[A-Za-z0-9_./:=@%+-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}
/** パスの引数を検査する。ハイフンで始まるものはオプションと取り違えられないよう ./ を補い、URL・プロトコル・@ファイル・改行は拒否する。 */
export function safePathArg(p: string, what = 'パス'): string {
  noNul(p, what);
  if (!p || /[\r\n]/.test(p)) throw new CommandError(`${what}が不正です`);
  if (/^[A-Za-z][A-Za-z0-9+.-]+:/.test(p)) throw new CommandError(`${what}に URL・プロトコル（${p.split(':')[0]}:）は指定できません（ローカルのパスだけ）`);
  if (p.startsWith('@')) throw new CommandError(`${what}は @ で始められません（ファイルの内容を引数として読み込む指定と取り違えられるため）`);
  if (p.includes('|')) throw new CommandError(`${what}に | は使えません`);
  return p.startsWith('-') ? `./${p}` : p;
}
const ext = (p: string) => (/\.([A-Za-z0-9]{1,5})$/.exec(p)?.[1] ?? '').toLowerCase();
const outPath = (p: string, allowed: readonly string[], what = '出力先') => {
  const safe = safePathArg(p, what);
  if (!allowed.includes(ext(safe))) throw new CommandError(`${what}の拡張子は ${allowed.join(' / ')} のどれかにしてください: ${p}`);
  return safe;
};
const int = (v: number | undefined, min: number, max: number, what: string) => {
  if (v === undefined) return undefined;
  if (!Number.isInteger(v) || v < min || v > max) throw new CommandError(`${what}は ${min}〜${max} の整数にしてください`);
  return String(v);
};
const num = (v: number | undefined, min: number, max: number, what: string) => {
  if (v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new CommandError(`${what}は ${min}〜${max} の数値にしてください`);
  return String(v);
};
export type Command = { file: string; args: string[] };

const MEDIA_OUT = ['mp4', 'mkv', 'webm', 'mov', 'mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus', 'gif', 'png', 'jpg', 'jpeg'];
/**
 * 動画・音声の変換（ffmpeg）。上書きしない（overwrite: true のときだけ）。
 * 注意: ffmpeg は -n（上書きしない）で既存の出力があっても、終了コード 0 を返すことがある（メッセージは stderr に出る）。
 * 成功の判定は終了コードだけでなく、実行前に出力が存在しないことを確認する。
 */
export function ffmpegConvert(o: { input: string; output: string; overwrite?: boolean; videoCodec?: 'libx264' | 'libx265' | 'libvpx-vp9' | 'copy'; audioCodec?: 'aac' | 'libopus' | 'libmp3lame' | 'copy'; crf?: number; maxWidth?: number; fps?: number; startSec?: number; durationSec?: number; noAudio?: boolean }): Command {
  const a = ['-hide_banner', '-loglevel', 'error', '-nostdin', o.overwrite ? '-y' : '-n'];
  const ss = num(o.startSec, 0, 86_400, '開始位置');
  if (ss) a.push('-ss', ss);
  a.push('-i', safePathArg(o.input, '入力'));
  const t = num(o.durationSec, 0.001, 86_400, '長さ');
  if (t) a.push('-t', t);
  if (o.videoCodec) a.push('-c:v', o.videoCodec);
  if (o.audioCodec) a.push('-c:a', o.audioCodec);
  const crf = int(o.crf, 0, 51, 'crf');
  if (crf) a.push('-crf', crf);
  const filters = [int(o.maxWidth, 16, 16384, '最大幅') && `scale='min(${o.maxWidth},iw)':-2`, int(o.fps, 1, 240, 'fps') && `fps=${o.fps}`].filter(Boolean);
  if (filters.length) a.push('-vf', filters.join(','));
  if (o.noAudio) a.push('-an');
  a.push(outPath(o.output, MEDIA_OUT));
  return { file: 'ffmpeg', args: a };
}
/** 動画の 1 コマを画像にする（サムネイル）。 */
export function ffmpegThumbnail(o: { input: string; output: string; atSec?: number; width?: number; overwrite?: boolean }): Command {
  return { file: 'ffmpeg', args: ['-hide_banner', '-loglevel', 'error', '-nostdin', o.overwrite ? '-y' : '-n', '-ss', num(o.atSec ?? 1, 0, 86_400, '位置')!, '-i', safePathArg(o.input, '入力'), '-frames:v', '1', '-vf', `scale=${int(o.width ?? 320, 16, 8192, '幅')}:-2`, outPath(o.output, ['png', 'jpg', 'jpeg'])] };
}
/** 動画から音声だけを取り出す。 */
export function ffmpegExtractAudio(o: { input: string; output: string; overwrite?: boolean }): Command {
  return { file: 'ffmpeg', args: ['-hide_banner', '-loglevel', 'error', '-nostdin', o.overwrite ? '-y' : '-n', '-i', safePathArg(o.input, '入力'), '-vn', outPath(o.output, ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus'])] };
}
/** 画像のリサイズ・変換（ImageMagick）。binary は 7 系の magick、6 系の convert。 */
export function magickResize(o: { input: string; output: string; maxWidth?: number; maxHeight?: number; quality?: number; strip?: boolean; binary?: 'magick' | 'convert' }): Command {
  const input = safePathArg(o.input, '入力');
  const output = outPath(o.output, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'tif', 'tiff']);
  if (output.includes('%') || input.includes('%')) throw new CommandError('パスに % は使えません（ImageMagick の書式指定と取り違えられるため）');
  const w = int(o.maxWidth, 1, 30000, '最大幅');
  const h = int(o.maxHeight, 1, 30000, '最大高さ');
  const a = [input, '-auto-orient'];
  if (w || h) a.push('-resize', `${w ?? ''}x${h ?? ''}>`); // 縮小だけ（拡大しない）
  if (o.strip !== false) a.push('-strip'); // 位置情報などのメタデータを除く
  const q = int(o.quality, 1, 100, '画質');
  if (q) a.push('-quality', q);
  a.push(output);
  return { file: o.binary ?? 'magick', args: a };
}
/** PDF をページごとの画像にする（poppler の pdftoppm）。出力は <prefix>-1.png のようになる。 */
export function pdfToImages(o: { input: string; outputPrefix: string; dpi?: number; format?: 'png' | 'jpeg'; firstPage?: number; lastPage?: number }): Command {
  const a = ['-r', int(o.dpi ?? 150, 30, 600, 'dpi')!, o.format === 'jpeg' ? '-jpeg' : '-png'];
  const f = int(o.firstPage, 1, 100000, '最初のページ');
  const l = int(o.lastPage, 1, 100000, '最後のページ');
  if (f) a.push('-f', f);
  if (l) a.push('-l', l);
  a.push(safePathArg(o.input, '入力'), safePathArg(o.outputPrefix, '出力の接頭辞'));
  return { file: 'pdftoppm', args: a };
}
/** 画像から文字を読み取る（tesseract）。結果は <outputBase>.txt。 */
export function tesseractOcr(o: { input: string; outputBase: string; lang?: string }): Command {
  const lang = o.lang ?? 'jpn+eng';
  if (!/^[A-Za-z_]{2,20}(\+[A-Za-z_]{2,20}){0,4}$/.test(lang)) throw new CommandError(`言語の指定が不正です: ${lang}`);
  return { file: 'tesseract', args: [safePathArg(o.input, '入力'), safePathArg(o.outputBase, '出力'), '-l', lang] };
}

const HOST = /^(?:[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?|\[[0-9A-Fa-f:.]{2,45}\])$/;
const USER = /^[A-Za-z_][A-Za-z0-9._-]{0,31}$/;
function sshOptions(o: { port?: number; identityFile?: string; connectTimeoutSec?: number; strictHostKeyChecking?: 'yes' | 'accept-new' }): string[] {
  const a = ['-o', 'BatchMode=yes', '-o', `ConnectTimeout=${int(o.connectTimeoutSec ?? 10, 1, 300, '接続のタイムアウト')}`, '-o', `StrictHostKeyChecking=${o.strictHostKeyChecking ?? 'yes'}`];
  const port = int(o.port, 1, 65535, 'ポート');
  if (port) a.push('-p', port);
  if (o.identityFile) a.push('-i', safePathArg(o.identityFile, '鍵ファイル'));
  return a;
}
/** SSH でリモートのコマンドを実行する。command は引数の配列で、リモートのシェル向けに安全に引用する。パスワード入力はしない（BatchMode）・ホスト鍵は確認する。 */
export function sshCommand(o: { host: string; user?: string; command: readonly string[]; port?: number; identityFile?: string; connectTimeoutSec?: number; strictHostKeyChecking?: 'yes' | 'accept-new' }): Command {
  if (!HOST.test(o.host)) throw new CommandError(`ホスト名が不正です: ${o.host}`);
  if (o.user !== undefined && !USER.test(o.user)) throw new CommandError(`ユーザー名が不正です: ${o.user}`);
  if (!o.command.length) throw new CommandError('リモートのコマンドが空です');
  return { file: 'ssh', args: [...sshOptions(o), '--', o.user ? `${o.user}@${o.host}` : o.host, o.command.map(shellQuote).join(' ')] };
}
const REMOTE = /^(?:[A-Za-z_][A-Za-z0-9._-]{0,31}@)?(?:[A-Za-z0-9][A-Za-z0-9.-]{0,251}|\[[0-9A-Fa-f:.]{2,45}\]):[^\r\n\0]+$/;
const rsyncPath = (p: string, what: string) => {
  noNul(p, what);
  if (/[\r\n]/.test(p) || !p) throw new CommandError(`${what}が不正です`);
  if (REMOTE.test(p)) {
    // host:path の形。"http://x/" や "rsync://host/module" のような URL（パスが // で始まる）は、リモートのパスではないので拒否する
    if (p.slice(p.indexOf(':') + 1).startsWith('//')) throw new CommandError(`${what}に URL・プロトコルは指定できません（user@host:/path の形だけ）`);
    return p;
  }
  return safePathArg(p, what);
};
/** rsync（ファイルの転送・同期）。既定は dry-run（--dry-run）。--delete は delete: true のときだけ。リモートは user@host:/path の形。 */
export function rsyncCommand(o: { src: string; dest: string; dryRun?: boolean; delete?: boolean; exclude?: readonly string[]; port?: number; identityFile?: string; checksum?: boolean }): Command {
  const a = ['--archive', '--human-readable', '--itemize-changes', '--no-motd'];
  if (o.dryRun !== false) a.push('--dry-run');
  if (o.delete) a.push('--delete-after');
  if (o.checksum) a.push('--checksum');
  for (const e of o.exclude ?? []) a.push(`--exclude=${noNul(e, '除外')}`);
  a.push('-e', ['ssh', ...sshOptions(o)].map(shellQuote).join(' '));
  a.push('--', rsyncPath(o.src, '転送元'), rsyncPath(o.dest, '転送先'));
  return { file: 'rsync', args: a };
}
const clip = (s: string, n: number) => [...noNul(s, '文字')].slice(0, n).join('').replace(/[\u0000-\u001f\u007f]/g, ' ');
/** デスクトップ通知。Linux は notify-send、macOS は osascript、Windows は PowerShell（Linux 以外は組み立てだけを検証していて、実機の表示は未確認）。 */
export function notifyDesktop(o: { title: string; message: string; platform?: NodeJS.Platform }): Command {
  const title = clip(o.title, 100);
  const message = clip(o.message, 400);
  const platform = o.platform ?? process.platform;
  if (platform === 'darwin') {
    const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return { file: 'osascript', args: ['-e', `display notification "${esc(message)}" with title "${esc(title)}"`] };
  }
  if (platform === 'win32') {
    const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
    const script = `Add-Type -AssemblyName System.Windows.Forms; $n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; $n.Visible = $true; $n.ShowBalloonTip(5000, ${q(title)}, ${q(message)}, 'Info'); Start-Sleep -Seconds 6; $n.Dispose()`;
    return { file: 'powershell', args: ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')] };
  }
  return { file: 'notify-send', args: ['--', title, message] };
}
