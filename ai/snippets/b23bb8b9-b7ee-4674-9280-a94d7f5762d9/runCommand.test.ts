import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CommandError, ffmpegConvert, ffmpegExtractAudio, ffmpegThumbnail, magickResize, notifyDesktop, pdfToImages, rsyncCommand, runCommand, safePathArg, shellQuote, sshCommand, tesseractOcr } from './runCommand';

const node = process.execPath;
const js = (code: string, ...args: string[]) => runCommand(node, ['-e', code, '--', ...args]);
const has = (bin: string) => spawnSync('which', [bin]).status === 0;
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, 'utf8')); // 終了済みで回収されていないもの（ゾンビ）は、生きていない
  } catch {
    return true;
  }
};
let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'runcmd-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));
const pngWidth = (path: string) => {
  const b = readFileSync(path);
  expect(b.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return b.readUInt32BE(16);
};

describe('runCommand', () => {
  it('標準出力・標準エラー・終了コード。失敗は例外ではなく結果で返る', async () => {
    const ok = await js('console.log("out"); console.error("err")');
    expect(ok).toMatchObject({ ok: true, code: 0, signal: null, stdout: 'out\n', stderr: 'err\n', timedOut: false, aborted: false });
    expect(ok.durationMs).toBeGreaterThanOrEqual(0);
    const ng = await js('process.exit(3)');
    expect([ng.ok, ng.code]).toEqual([false, 3]);
    expect((await runCommand(node, ['-e', 'process.exit(3)'], { okCodes: [0, 3] })).ok).toBe(true);
    const sig = await js('process.kill(process.pid, "SIGTERM")');
    expect([sig.ok, sig.code, sig.signal]).toEqual([false, null, 'SIGTERM']);
  });
  it('見つからないコマンドは error に入る（例外にならない）', async () => {
    const r = await runCommand('definitely-not-a-command-xyz', []);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/ENOENT/);
  });
  it('シェルを使わない: ; | $() ` & > 空白・引用符・改行・日本語を含む値も、そのまま 1 つの引数になる', async () => {
    const evil = ['; touch PWNED', '$(touch PWNED)', '`touch PWNED`', '| touch PWNED', '&& touch PWNED', '> PWNED', 'a b  c', `it's "quoted"`, '日本語 引数', 'line1\nline2', '-rf', '*', '~', '$HOME'];
    const r = await runCommand(node, ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...evil], { cwd: dir });
    expect(JSON.parse(r.stdout)).toEqual(evil);
    expect(existsSync(join(dir, 'PWNED'))).toBe(false);
  });
  it('環境変数は許可したものだけ渡る（秘密が漏れない）。追加・引き継ぎの指定ができる', async () => {
    process.env.SECRET_API_KEY = 'top-secret';
    process.env.ALLOWED_ONE = 'visible';
    try {
      const show = (o = {}) => runCommand(node, ['-e', 'console.log(JSON.stringify({ s: process.env.SECRET_API_KEY ?? null, a: process.env.ALLOWED_ONE ?? null, x: process.env.EXTRA ?? null, path: !!process.env.PATH }))'], o);
      expect(JSON.parse((await show()).stdout)).toEqual({ s: null, a: null, x: null, path: true });
      expect(JSON.parse((await show({ inheritEnv: ['PATH', 'ALLOWED_ONE'], env: { EXTRA: '日本語' } })).stdout)).toEqual({ s: null, a: 'visible', x: '日本語', path: true });
      await expect(runCommand(node, [], { env: { 'BAD NAME': '1' } })).rejects.toThrow(CommandError);
      await expect(runCommand(node, [], { env: { OK: 'a\0b' } })).rejects.toThrow(CommandError);
    } finally {
      delete process.env.SECRET_API_KEY;
      delete process.env.ALLOWED_ONE;
    }
  });
  it('標準入力・cwd', async () => {
    expect((await runCommand(node, ['-e', 'process.stdin.pipe(process.stdout)'], { input: '日本語の入力\n' })).stdout).toBe('日本語の入力\n');
    expect((await runCommand(node, ['-e', 'process.stdin.pipe(process.stdout)'], { input: new Uint8Array([104, 105]) })).stdout).toBe('hi');
    const big = 'x'.repeat(2_000_000);
    expect((await runCommand(node, ['-e', 'let n=0;process.stdin.on("data",c=>n+=c.length).on("end",()=>console.log(n))'], { input: big, maxOutputBytes: 100 })).stdout).toBe('2000000\n');
    expect((await runCommand(node, ['-e', 'console.log(process.cwd())'], { cwd: dir })).stdout.trim()).toBe(realpathSync(dir));
    expect((await runCommand(node, ['-e', '1'], { input: 'ignored' })).ok).toBe(true); // 子が stdin を読まなくても落ちない
  });
  it('タイムアウト: 子プロセスの木ごと終了する（孫プロセスも残らない）', async () => {
    const pidFile = join(dir, 'grandchild.pid');
    const code = `const {spawn}=require('node:child_process');const c=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});require('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(c.pid));setInterval(()=>{},1000)`;
    const t = Date.now();
    const r = await runCommand(node, ['-e', code], { timeoutMs: 800, killGraceMs: 300 });
    expect(r).toMatchObject({ ok: false, timedOut: true });
    expect(Date.now() - t).toBeLessThan(5000);
    const grand = Number(readFileSync(pidFile, 'utf8'));
    await new Promise((res) => setTimeout(res, 300));
    expect(alive(grand)).toBe(false);
  });
  it('SIGTERM を無視する子も、猶予のあとに SIGKILL で終わらせる', async () => {
    const r = await runCommand(node, ['-e', 'process.on("SIGTERM",()=>{});setInterval(()=>{},1000)'], { timeoutMs: 400, killGraceMs: 300 });
    expect([r.timedOut, r.signal]).toEqual([true, 'SIGKILL']);
  });
  it('出力の上限: 超えた分は捨てて truncated にする（メモリを使い切らない）。日本語が上限の途中で切れても壊れない', async () => {
    const r = await js('const s="あ".repeat(100000);process.stdout.write(s);process.stderr.write("e".repeat(5000))');
    expect(r.ok).toBe(true);
    expect(r.stdout.length).toBeGreaterThan(0);
    const small = await runCommand(node, ['-e', 'process.stdout.write("x".repeat(5_000_000)); process.stderr.write("y".repeat(10))'], { maxOutputBytes: 1000 });
    expect(small.stdout.length).toBe(1000);
    expect(small.truncated).toEqual({ stdout: true, stderr: false });
    expect(small.stderr).toBe('y'.repeat(10));
    const multi = await runCommand(node, ['-e', 'process.stdout.write("あいうえお".repeat(1000))'], { maxOutputBytes: 100 });
    expect(multi.truncated.stdout).toBe(true);
    expect(multi.stdout.length).toBeGreaterThan(30);
  });
  it('チャンクの切れ目で文字が壊れない（小さく何度も書き出す）', async () => {
    const r = await js('const b=Buffer.from("日本語のテキスト🙂".repeat(50));let i=0;const t=setInterval(()=>{process.stdout.write(b.subarray(i,i+1));i++;if(i>=b.length){clearInterval(t)}},0)');
    expect(r.stdout).toBe('日本語のテキスト🙂'.repeat(50));
  });
  it('AbortSignal で中断できる。すでに中断済みなら起動してすぐ終わる', async () => {
    const ac = new AbortController();
    const p = runCommand(node, ['-e', 'setInterval(()=>{},1000)'], { signal: ac.signal, killGraceMs: 200 });
    setTimeout(() => ac.abort(), 200);
    expect(await p).toMatchObject({ ok: false, aborted: true });
    const pre = new AbortController();
    pre.abort();
    expect(await runCommand(node, ['-e', 'setInterval(()=>{},1000)'], { signal: pre.signal, killGraceMs: 200 })).toMatchObject({ aborted: true, ok: false });
  });
  it('並列に実行しても結果が混ざらない', async () => {
    const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => js('console.log(process.argv[1])', String(i))));
    expect(rs.map((r) => r.stdout.trim())).toEqual(Array.from({ length: 12 }, (_, i) => String(i)));
  });
  it('不正な指定は CommandError（NUL・空・配列でない・許可リスト外・複数行）', async () => {
    await expect(runCommand('')).rejects.toThrow(CommandError);
    await expect(runCommand('a\nb')).rejects.toThrow(CommandError);
    await expect(runCommand('a\0b')).rejects.toThrow(CommandError);
    await expect(runCommand(node, ['ok', 'a\0b'])).rejects.toThrow(/引数 2/);
    await expect(runCommand(node, 'not-array' as never)).rejects.toThrow(/配列/);
    await expect(runCommand(node, [1 as never])).rejects.toThrow(CommandError);
    await expect(runCommand('rm', ['-rf', '/'], { allow: ['git'] })).rejects.toThrow(/許可されていない/);
    expect((await runCommand(node, ['-e', '1'], { allow: [node] })).ok).toBe(true);
  });
});

describe('引数の検査', () => {
  it('shellQuote: 安全な文字はそのまま・それ以外は単一引用符で囲む（引用符も安全）', () => {
    expect(shellQuote('/var/log/app.log')).toBe('/var/log/app.log');
    expect(shellQuote('a b')).toBe("'a b'");
    expect(shellQuote("it's")).toBe(`'it'\\''s'`);
    expect(shellQuote('$(id); `x` | y')).toBe("'$(id); `x` | y'");
    expect(shellQuote('')).toBe("''");
    expect(() => shellQuote('a\0')).toThrow(CommandError);
    // 実際のシェルで 1 つの引数として復元される
    const hostile = `a'b"c $(touch ${join(dir, 'Q')}) \`x\` ; | & \\ 日本語 \n`;
    expect(spawnSync('sh', ['-c', `printf %s ${shellQuote(hostile)}`]).stdout.toString()).toBe(hostile);
    expect(existsSync(join(dir, 'Q'))).toBe(false);
  });
  it('safePathArg: ハイフンで始まるものは ./ を補い、URL・プロトコル・@ファイル・| ・改行は拒否する', () => {
    expect(safePathArg('-rf')).toBe('./-rf');
    expect(safePathArg('/abs/path.mp4')).toBe('/abs/path.mp4');
    expect(safePathArg('C:\\dir\\a.png')).toBe('C:\\dir\\a.png'); // ドライブ文字は許す
    expect(safePathArg('日本語/資料.png')).toBe('日本語/資料.png');
    for (const bad of ['http://x/a.png', 'https://x', 'ftp://x', 'concat:a|b', 'pipe:0', 'msl:evil.msl', 'file:/etc/passwd', 'ephemeral:x', '@/etc/passwd', 'a|b', 'a\nb', '', 'a\0']) expect(() => safePathArg(bad), bad).toThrow(CommandError);
  });
});

describe('ffmpeg・ImageMagick・pdftoppm・tesseract のビルダー', () => {
  it('ffmpegConvert: 上書きしない・範囲検査・拡張子の許可', () => {
    const c = ffmpegConvert({ input: 'in.mov', output: 'out.mp4', videoCodec: 'libx264', audioCodec: 'aac', crf: 23, maxWidth: 1280, fps: 30, startSec: 1.5, durationSec: 10 });
    expect(c).toEqual({ file: 'ffmpeg', args: ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-ss', '1.5', '-i', 'in.mov', '-t', '10', '-c:v', 'libx264', '-c:a', 'aac', '-crf', '23', '-vf', "scale='min(1280,iw)':-2,fps=30", 'out.mp4'] });
    expect(ffmpegConvert({ input: 'a.mov', output: 'b.mp3', overwrite: true, noAudio: false }).args).toContain('-y');
    expect(() => ffmpegConvert({ input: 'in.mov', output: 'out.exe' })).toThrow(/拡張子/);
    expect(() => ffmpegConvert({ input: 'in.mov', output: 'out' })).toThrow(/拡張子/);
    expect(() => ffmpegConvert({ input: 'in.mov', output: 'out.mp4', crf: 99 })).toThrow(/crf/);
    expect(() => ffmpegConvert({ input: 'in.mov', output: 'out.mp4', maxWidth: 1.5 })).toThrow(/最大幅/);
    expect(() => ffmpegConvert({ input: 'in.mov', output: 'out.mp4', startSec: -1 })).toThrow(/開始位置/);
    expect(() => ffmpegConvert({ input: 'http://evil/x.mp4', output: 'out.mp4' })).toThrow(/URL/);
    expect(ffmpegConvert({ input: 'in.mov', output: 'out.mp4', videoCodec: 'libx264; rm -rf /' as never }).args).toContain('libx264; rm -rf /'); // シェルを通らないので、1 つの引数にすぎない（ffmpeg がコーデック名として拒否する）
    expect(ffmpegConvert({ input: '-i', output: '-o.mp4' }).args.slice(-3)).toEqual(['-i', './-i', './-o.mp4']); // オプションと取り違えない
  });
  it('サムネイル・音声の取り出し・画像の縮小・PDF の画像化・OCR', () => {
    expect(ffmpegThumbnail({ input: 'm.mp4', output: 't.png', atSec: 3, width: 480 }).args).toEqual(['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-ss', '3', '-i', 'm.mp4', '-frames:v', '1', '-vf', 'scale=480:-2', 't.png']);
    expect(ffmpegExtractAudio({ input: 'm.mp4', output: 'a.mp3' }).args.slice(-4)).toEqual(['-i', 'm.mp4', '-vn', 'a.mp3']);
    expect(magickResize({ input: 'a.png', output: 'b.jpg', maxWidth: 200, maxHeight: 100, quality: 80 })).toEqual({ file: 'magick', args: ['a.png', '-auto-orient', '-resize', '200x100>', '-strip', '-quality', '80', 'b.jpg'] });
    expect(magickResize({ input: 'a.png', output: 'b.png', maxWidth: 50, strip: false, binary: 'convert' })).toEqual({ file: 'convert', args: ['a.png', '-auto-orient', '-resize', '50x>', 'b.png'] });
    expect(() => magickResize({ input: '%d.png', output: 'b.png' })).toThrow(/%/);
    expect(() => magickResize({ input: 'a.png', output: 'b.svg' })).toThrow(/拡張子/);
    expect(() => magickResize({ input: 'msl:x.msl', output: 'b.png' })).toThrow(/プロトコル/);
    expect(() => magickResize({ input: '@list.txt', output: 'b.png' })).toThrow(/@/);
    expect(pdfToImages({ input: 'd.pdf', outputPrefix: 'out/p', dpi: 200, format: 'jpeg', firstPage: 1, lastPage: 3 })).toEqual({ file: 'pdftoppm', args: ['-r', '200', '-jpeg', '-f', '1', '-l', '3', 'd.pdf', 'out/p'] });
    expect(() => pdfToImages({ input: 'd.pdf', outputPrefix: 'p', dpi: 5 })).toThrow(/dpi/);
    expect(tesseractOcr({ input: 's.png', outputBase: 'o' })).toEqual({ file: 'tesseract', args: ['s.png', 'o', '-l', 'jpn+eng'] });
    expect(() => tesseractOcr({ input: 's.png', outputBase: 'o', lang: 'eng; rm' })).toThrow(/言語/);
  });
  it.skipIf(!has('ffmpeg'))('ffmpeg で実際に: 動画を作り、サムネイル・変換・音声の取り出しができる（上書きしない）', async () => {
    const src = join(dir, 'src.mp4');
    const gen = await runCommand('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-shortest', '-pix_fmt', 'yuv420p', src], { timeoutMs: 60_000 });
    expect(gen.ok, gen.stderr).toBe(true);
    const thumb = ffmpegThumbnail({ input: src, output: join(dir, 'thumb.png'), atSec: 1, width: 160 });
    expect((await runCommand(thumb.file, thumb.args)).ok).toBe(true);
    expect(pngWidth(join(dir, 'thumb.png'))).toBe(160);
    const before = statSync(join(dir, 'thumb.png'));
    const again = await runCommand(thumb.file, thumb.args); // 上書きしない（ffmpeg は終了コード 0 を返すことがあるので、ファイルが変わっていないことで確かめる）
    expect(again.stderr).toMatch(/already exists/);
    expect(statSync(join(dir, 'thumb.png')).mtimeMs).toBe(before.mtimeMs);
    const small = ffmpegConvert({ input: src, output: join(dir, 'small.mp4'), videoCodec: 'libx264', crf: 30, maxWidth: 160, noAudio: true });
    const conv = await runCommand(small.file, small.args, { timeoutMs: 120_000 });
    expect(conv.ok, conv.stderr).toBe(true);
    expect(existsSync(join(dir, 'small.mp4'))).toBe(true);
    const audio = ffmpegExtractAudio({ input: src, output: join(dir, 'a.mp3') });
    expect((await runCommand(audio.file, audio.args)).ok).toBe(true);
    expect(readFileSync(join(dir, 'a.mp3')).length).toBeGreaterThan(1000);
  });
  it.skipIf(!has('convert'))('ImageMagick で実際に: 縮小だけ（拡大しない）で、メタデータを除く', async () => {
    const png = join(dir, 'big.png');
    await runCommand('convert', ['-size', '400x300', 'xc:red', png]);
    const out = join(dir, 'resized.png');
    const m = magickResize({ input: png, output: out, maxWidth: 100, binary: 'convert' });
    expect((await runCommand(m.file, m.args)).ok).toBe(true);
    expect(pngWidth(out)).toBe(100);
    const noGrow = join(dir, 'nogrow.png');
    const m2 = magickResize({ input: out, output: noGrow, maxWidth: 500, binary: 'convert' });
    await runCommand(m2.file, m2.args);
    expect(pngWidth(noGrow)).toBe(100); // 大きくならない
  });
  it.skipIf(!has('pdftoppm') || !has('convert'))('pdftoppm で実際に: PDF をページごとの画像にする', async () => {
    const pdf = join(dir, 'doc.pdf');
    await runCommand('convert', ['-size', '200x100', 'xc:white', pdf]);
    if (!existsSync(pdf)) return; // ImageMagick の設定で PDF を書けない環境
    const c = pdfToImages({ input: pdf, outputPrefix: join(dir, 'page'), dpi: 72 });
    const r = await runCommand(c.file, c.args);
    expect(r.ok, r.stderr).toBe(true);
    expect(existsSync(join(dir, 'page-1.png'))).toBe(true);
  });
});

describe('ssh・rsync・デスクトップ通知のビルダー', () => {
  it('sshCommand: パスワード入力なし・ホスト鍵を確認・リモートのコマンドは安全に引用される', () => {
    const c = sshCommand({ host: 'srv.example.com', user: 'deploy', port: 2222, identityFile: '~/.ssh/id', command: ['ls', '-l', '/var/log/my app', "it's; rm -rf /"] });
    expect(c).toEqual({ file: 'ssh', args: ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'StrictHostKeyChecking=yes', '-p', '2222', '-i', '~/.ssh/id', '--', 'deploy@srv.example.com', `ls -l '/var/log/my app' 'it'\\''s; rm -rf /'`] });
    expect(sshCommand({ host: '[::1]', command: ['uptime'], strictHostKeyChecking: 'accept-new' }).args).toContain('StrictHostKeyChecking=accept-new');
    for (const host of ['-oProxyCommand=touch x', 'a b', 'a;b', '', 'host\n', '$(id)', '-host']) expect(() => sshCommand({ host, command: ['x'] }), host).toThrow(/ホスト名/);
    expect(() => sshCommand({ host: 'h', user: '-x', command: ['x'] })).toThrow(/ユーザー名/);
    expect(() => sshCommand({ host: 'h', user: 'a b', command: ['x'] })).toThrow(/ユーザー名/);
    expect(() => sshCommand({ host: 'h', command: [] })).toThrow(/空/);
    expect(() => sshCommand({ host: 'h', command: ['x'], port: 70000 })).toThrow(/ポート/);
    expect(() => sshCommand({ host: 'h', command: ['x'], identityFile: 'http://x/key' })).toThrow(/プロトコル/);
  });
  it('rsyncCommand: 既定は dry-run。--delete は明示したときだけ。リモートの形式を検査する', () => {
    const c = rsyncCommand({ src: './dist/', dest: 'deploy@srv.example.com:/srv/app/', exclude: ['*.map', '.git'], port: 2200 });
    expect(c.file).toBe('rsync');
    expect(c.args.slice(0, 5)).toEqual(['--archive', '--human-readable', '--itemize-changes', '--no-motd', '--dry-run']);
    expect(c.args).not.toContain('--delete-after');
    expect(c.args).toContain('--exclude=*.map');
    expect(c.args.slice(-3)).toEqual(['--', './dist/', 'deploy@srv.example.com:/srv/app/']);
    expect(c.args[c.args.indexOf('-e') + 1]).toBe('ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes -p 2200');
    const real = rsyncCommand({ src: 'a/', dest: 'b/', dryRun: false, delete: true, checksum: true });
    expect(real.args).toEqual(expect.arrayContaining(['--delete-after', '--checksum']));
    expect(real.args).not.toContain('--dry-run');
    expect(rsyncCommand({ src: '-rf', dest: 'b/' }).args.slice(-3)).toEqual(['--', './-rf', 'b/']);
    expect(() => rsyncCommand({ src: 'http://x/', dest: 'b/' })).toThrow(/プロトコル/);
    expect(() => rsyncCommand({ src: '@list', dest: 'b/' })).toThrow(/@/);
    expect(() => rsyncCommand({ src: 'a/', dest: 'host:/x\ny' })).toThrow(CommandError);
    expect(() => rsyncCommand({ src: 'a/', dest: 'b/', exclude: ['a\0'] })).toThrow(CommandError);
  });
  it('notifyDesktop: OS ごとの引数。引用符・改行・長すぎる文字を安全に扱う', () => {
    expect(notifyDesktop({ title: '完了', message: '3 件', platform: 'linux' })).toEqual({ file: 'notify-send', args: ['--', '完了', '3 件'] });
    expect(notifyDesktop({ title: '-t 1 --urgency=critical', message: 'x', platform: 'linux' }).args[1]).toBe('-t 1 --urgency=critical'); // -- のあとなのでオプションにならない
    expect(notifyDesktop({ title: 'a\nb\u0000'.replace('\u0000', ''), message: 'm', platform: 'linux' }).args[1]).toBe('a b');
    const mac = notifyDesktop({ title: 'T"i\\tle', message: 'say "hi" \\ done', platform: 'darwin' });
    expect(mac).toEqual({ file: 'osascript', args: ['-e', 'display notification "say \\"hi\\" \\\\ done" with title "T\\"i\\\\tle"'] });
    const evil = notifyDesktop({ title: '"; do shell script "touch x"; "', message: 'm', platform: 'darwin' }).args[1]!;
    expect(evil).toBe('display notification "m" with title "\\"; do shell script \\"touch x\\"; \\""');
    const win = notifyDesktop({ title: "it's", message: "'; Remove-Item x; '", platform: 'win32' });
    const script = Buffer.from(win.args[3]!, 'base64').toString('utf16le');
    expect(win.args.slice(0, 3)).toEqual(['-NoProfile', '-NonInteractive', '-EncodedCommand']);
    expect(script).toContain(`ShowBalloonTip(5000, 'it''s', '''; Remove-Item x; ''', 'Info')`);
    expect([...notifyDesktop({ title: 'あ'.repeat(500), message: 'い'.repeat(900), platform: 'linux' }).args.slice(1)].map((s) => [...s].length)).toEqual([100, 400]);
    expect(() => notifyDesktop({ title: 'a\0', message: 'b' })).toThrow(CommandError);
  });
});
