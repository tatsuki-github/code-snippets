import { spawnSync } from 'node:child_process';
import { PassThrough, Readable, Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  CliError, EXIT, Progress, PromptClosedError, createColors, createPrompter, formatBytes, formatDuration, generateCompletion, padEndWidth,
  readAllInput, readInputLines, renderProgressBar, renderTable, runMain, stripAnsi, supportsColor, truncateWidth, visibleWidth,
} from './cliTerminal';

const sink = () => {
  const chunks: string[] = [];
  const w = new Writable({ write(c, _e, cb) { chunks.push(String(c)); cb(); } });
  return Object.assign(w, { text: () => chunks.join('') });
};
const feed = (...lines: string[]) => Readable.from([lines.map((l) => l + '\n').join('')]);

describe('色', () => {
  it('NO_COLOR・FORCE_COLOR・TERM=dumb・TTY の優先順位', () => {
    expect(supportsColor({ env: {}, isTTY: true })).toBe(true);
    expect(supportsColor({ env: {}, isTTY: false })).toBe(false);
    expect(supportsColor({ env: { NO_COLOR: '1' }, isTTY: true })).toBe(false);
    expect(supportsColor({ env: { NO_COLOR: '' }, isTTY: true })).toBe(true); // 空の NO_COLOR は無視（仕様どおり）
    expect(supportsColor({ env: { FORCE_COLOR: '1' }, isTTY: false })).toBe(true);
    expect(supportsColor({ env: { FORCE_COLOR: '0' }, isTTY: true })).toBe(true);
    expect(supportsColor({ env: { NO_COLOR: '1', FORCE_COLOR: '1' }, isTTY: true })).toBe(false);
    expect(supportsColor({ env: { TERM: 'dumb' }, isTTY: true })).toBe(false);
  });
  it('無効なら素の文字列。有効なら入れ子でも内側のあとに外側を再開し、stripAnsi で元に戻る', () => {
    expect(createColors(false).red('x')).toBe('x');
    const c = createColors(true);
    expect(c.red('x')).toBe('\u001b[31mx\u001b[39m');
    const nested = c.red(`a${c.green('b')}c`);
    expect(nested).toBe('\u001b[31ma\u001b[32mb\u001b[39m\u001b[31mc\u001b[39m');
    expect(stripAnsi(nested)).toBe('abc');
    expect(stripAnsi('\u001b]8;;http://x\u0007link\u001b]8;;\u0007 \u001b[2K\u001b[1;31mR\u001b[0m')).toBe('link R');
  });
  it('stripAnsi は巨大な壊れた入力でも暴走しない', () => {
    const t = Date.now();
    stripAnsi('\u001b['.repeat(100000) + '\u001b]' + 'x'.repeat(100000));
    expect(Date.now() - t).toBeLessThan(1000);
  });
});

describe('表示幅と表', () => {
  it('全角・絵文字は 2、結合文字・ゼロ幅・ANSI は 0', () => {
    expect(visibleWidth('abc')).toBe(3);
    expect(visibleWidth('日本語')).toBe(6);
    expect(visibleWidth('ｱｲｳ')).toBe(3); // 半角カナ
    expect(visibleWidth('Ａ')).toBe(2); // 全角英字
    expect(visibleWidth('é')).toBe(1); // e + 結合アクセント
    expect(visibleWidth('😀')).toBe(2);
    expect(visibleWidth('\u001b[31m赤\u001b[39m')).toBe(2);
    expect(visibleWidth('a​b')).toBe(2);
  });
  it('パディングと切り詰め（全角の途中では切らない）', () => {
    expect(padEndWidth('日本', 6)).toBe('日本  ');
    expect(truncateWidth('日本語テキスト', 7)).toBe('日本語…'); // 6 + 1
    expect(truncateWidth('日本語テキスト', 6)).toBe('日本…'); // 4 + 1（5 桁目で全角が入らない）
    expect(truncateWidth('abc', 10)).toBe('abc');
    expect(visibleWidth(truncateWidth('あいうえお'.repeat(10), 9))).toBeLessThanOrEqual(9);
  });
  it('表: 日本語でも列がそろい、右寄せ・ヘッダー・改行つきセル・列数の不揃いを扱う', () => {
    const t = renderTable([['りんご', 120], ['ばなな\nジュース', 5], ['x']], { header: ['品名', '価格'], align: ['left', 'right'] });
    expect(t.split('\n')).toEqual(['品名             価格', 'りんご            120', 'ばなな ジュース     5', 'x']);
    const widths = t.split('\n').slice(0, 3).map((l) => visibleWidth(l));
    expect(new Set(widths).size).toBe(1); // 日本語を含んでも各行の表示幅がそろう
    expect(renderTable([])).toBe('');
  });
});

describe('整形・進捗', () => {
  it('バイト数と時間', () => {
    expect([0, 1023, 1024, 1536, 1048576, 10 * 1024 ** 3, -1, NaN].map(formatBytes)).toEqual(['0 B', '1023 B', '1.00 KB', '1.50 KB', '1.00 MB', '10.0 GB', '?', '?']);
    expect([0, 59_400, 61_000, 3_725_000, -1].map(formatDuration)).toEqual(['0秒', '59秒', '1分01秒', '1時間02分', '?']);
  });
  it('進捗バー: 0・途中・100%・範囲外・total 0・NaN', () => {
    expect(renderProgressBar(0, 10, { width: 10 })).toBe('[          ]  0%  0/10');
    expect(renderProgressBar(5, 10, { width: 10 })).toBe('[====>     ] 50%  5/10');
    expect(renderProgressBar(10, 10, { width: 10 })).toBe('[==========]100%  10/10');
    expect(renderProgressBar(99, 10, { width: 10 })).toBe('[==========]100%  10/10');
    expect(renderProgressBar(-5, 10, { width: 10 })).toBe('[          ]  0%  0/10');
    expect(renderProgressBar(3, 0, { width: 4 })).toBe('[    ]  0%  0/0');
    expect(renderProgressBar(NaN, 10, { width: 4 })).toBe('[    ]  0%  0/10');
    for (let i = 0; i <= 100; i++) expect(stripAnsi(renderProgressBar(i, 100, { width: 20 })).indexOf(']'), `i=${i}`).toBe(21); // 棒の幅は常に一定
  });
  it('非 TTY は 10% ごとに 1 行だけ、TTY は行を書き換え、間隔で間引き、最後に改行', () => {
    const log = sink();
    const p = new Progress({ out: log, isTTY: false, total: 100, width: 10 });
    for (let i = 0; i <= 100; i++) p.update(i);
    p.finish();
    const lines = log.text().trim().split('\n');
    expect(lines).toHaveLength(11); // 9%・19%・…・99%・100%（29/100*100 の浮動小数点の誤差で 1 行欠けないこと）
    expect(lines.map((l) => l.match(/(\d+)%/)![1])).toEqual(['9', '19', '29', '39', '49', '59', '69', '79', '89', '99', '100']);
    expect(lines.at(-1)).toContain('100%');
    const tty = sink();
    let t = 0;
    const q = new Progress({ out: tty, isTTY: true, total: 10, width: 10, now: () => t, minIntervalMs: 100 });
    q.update(1); t += 10; q.update(2); t += 10; q.update(3); t += 200; q.update(4); q.update(10); q.finish(); q.update(1);
    expect(tty.text().match(/\r/g)).toHaveLength(3); // 1 回目・200ms 後・100% は間隔に関係なく
    expect(tty.text().endsWith('\n')).toBe(true);
    expect(tty.text()).toContain('\u001b[2K');
  });
});

describe('対話', () => {
  it('ask: 既定値・検証のやり直し・空入力', async () => {
    const out = sink();
    const p = createPrompter({ input: feed('', 'abc', '', '123', '12'), output: out });
    expect(await p.ask('名前', { default: 'world' })).toBe('world');
    expect(await p.ask('名前')).toBe('abc');
    expect(await p.ask('数字', { validate: (v) => (/^\d+$/.test(v) ? null : '数字で') })).toBe('123'); // '' → エラー → '123'
    expect(out.text()).toContain('名前 [world]: ');
    expect(out.text()).toContain('  数字で');
    p.close();
  });
  it('検証に続けて失敗したら例外。EOF は既定値があれば既定値、なければ PromptClosedError', async () => {
    const p = createPrompter({ input: feed('a', 'b', 'c'), output: sink() });
    await expect(p.ask('x', { validate: () => 'ng', maxAttempts: 3 })).rejects.toThrow(/3 回/);
    const q = createPrompter({ input: Readable.from([]), output: sink() });
    expect(await q.ask('値', { default: 'd' })).toBe('d');
    await expect(q.ask('値')).rejects.toBeInstanceOf(PromptClosedError);
    expect(await q.confirm('続けますか', { default: true })).toBe(true);
    expect(await q.confirm('続けますか', { default: false })).toBe(false);
    await expect(q.confirm('続けますか')).rejects.toThrow(PromptClosedError);
  });
  it('confirm と select', async () => {
    const p = createPrompter({ input: feed('y', 'N', 'maybe', 'はい', '2', '9', '1', ''), output: sink() });
    expect(await p.confirm('a')).toBe(true);
    expect(await p.confirm('b', { default: true })).toBe(false);
    expect(await p.confirm('c')).toBe(true); // maybe → やり直し → はい
    expect(await p.select('色は', ['red', 'green', 'blue'] as const)).toBe('green');
    expect(await p.select('色は', ['red', 'green', 'blue'] as const)).toBe('red'); // 9 → やり直し → 1
    expect(await p.select('色は', ['red', 'green', 'blue'] as const, { default: 'blue' })).toBe('blue');
  });
  it('入力が先に溜まっていても、遅れて質問しても順番どおりに受け取る', async () => {
    const input = new PassThrough();
    const p = createPrompter({ input, output: sink() });
    input.write('one\ntwo\n');
    await new Promise((r) => setTimeout(r, 20));
    expect(await p.ask('1')).toBe('one');
    const pending = p.ask('2');
    const pending3 = p.ask('3'); // 並行して呼んでも順番に割り当てられる
    input.write('three\n');
    expect(await pending).toBe('two');
    expect(await pending3).toBe('three');
  });
});

describe('標準入力', () => {
  it('全部読む（BOM 除去・マルチバイトがチャンクをまたいでも壊れない・上限）', async () => {
    const bytes = Buffer.from('\uFEFF日本語のテキスト');
    const chunks = Array.from(bytes, (b) => Buffer.from([b])); // 1 バイトずつ
    expect(await readAllInput(Readable.from(chunks))).toBe('日本語のテキスト');
    await expect(readAllInput(Readable.from([Buffer.alloc(100)]), { maxBytes: 50 })).rejects.toThrow(/上限/);
  });
  it('1 行ずつ（CRLF・BOM・最後の改行なし）', async () => {
    const lines: string[] = [];
    for await (const l of readInputLines(Readable.from(['\uFEFFa\r\nb\n', 'c']))) lines.push(l);
    expect(lines).toEqual(['a', 'b', 'c']);
  });
});

describe('runMain と終了コード', () => {
  const run = async (main: () => Promise<number | void>, opts: { debug?: boolean } = {}) => {
    const err = sink();
    const codes: number[] = [];
    await runMain(main, { err, exit: (c) => codes.push(c), name: 'tool', ...opts });
    return { codes, err: err.text() };
  };
  it('正常終了は 0、数値を返せばそれ、CliError はメッセージ・ヒント・コード', async () => {
    expect((await run(async () => {})).codes).toEqual([0]);
    expect((await run(async () => 3)).codes).toEqual([3]);
    const r = await run(async () => { throw new CliError('引数が足りません', EXIT.USAGE, '--help を見てください'); });
    expect(r.codes).toEqual([2]);
    expect(r.err).toBe('tool: 引数が足りません\n  ヒント: --help を見てください\n');
  });
  it('予期しない例外は 1 行（DEBUG のときだけスタック）。EPIPE は静かに 0', async () => {
    const a = await run(async () => { throw new Error('boom'); });
    expect(a.codes).toEqual([1]);
    expect(a.err).toBe('tool: 予期しないエラー: boom\n');
    expect((await run(async () => { throw new Error('boom'); }, { debug: true })).err).toContain('at ');
    expect((await run(async () => { throw Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }); })).codes).toEqual([0]);
    expect((await run(async () => { throw 'string' as unknown as Error; })).err).toContain('string');
  });
});

describe('シェル補完', () => {
  const spec = { name: 'mytool', options: ['--help', '--version'], commands: [{ name: 'build', options: ['--watch', '--out'] }, { name: 'test', options: ['--coverage'] }, { name: 'init' }] };
  const bashComplete = (script: string, words: string[]): string[] => {
    const cword = words.length - 1;
    const r = spawnSync('bash', ['-c', `${script}\nCOMP_WORDS=(${words.map((w) => `'${w}'`).join(' ')}); COMP_CWORD=${cword}; _mytool_complete; printf '%s\\n' "\${COMPREPLY[@]}"`], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    return r.stdout.split('\n').filter(Boolean);
  };
  it('bash: 実際の bash でサブコマンドとオプションが補完される', () => {
    const s = generateCompletion('bash', spec);
    expect(bashComplete(s, ['mytool', 'b'])).toEqual(['build']);
    expect(bashComplete(s, ['mytool', ''])).toEqual(['build', 'test', 'init', '--help', '--version']);
    expect(bashComplete(s, ['mytool', 'build', '--w'])).toEqual(['--watch']);
    expect(bashComplete(s, ['mytool', 'test', '--'])).toEqual(['--coverage', '--help', '--version']); // 全体のオプションも使える
    expect(bashComplete(s, ['mytool', 'init', '--v'])).toEqual(['--version']);
    expect(spawnSync('bash', ['-n'], { input: s }).status).toBe(0);
  });
  it('zsh / fish の出力の形と、シェルへの注入になる名前の拒否', () => {
    expect(generateCompletion('zsh', spec)).toMatch(/^#compdef mytool\n/);
    expect(generateCompletion('fish', spec)).toContain("complete -c mytool -n '__fish_seen_subcommand_from build' -a '--watch --out'");
    for (const bad of ['a b', 'x;rm -rf /', '$(id)', '`id`', "a'b", 'a"b', '', '-', '--', 'a\nb', '../x']) {
      expect(() => generateCompletion('bash', { name: 'ok', commands: [{ name: bad }] }), bad).toThrow(/補完に使えない/);
      expect(() => generateCompletion('fish', { name: 'ok', options: [bad] }), bad).toThrow();
    }
    expect(() => generateCompletion('bash', { name: 'x y' })).toThrow();
  });
});
