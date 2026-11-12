import { describe, expect, it } from 'vitest';
import { CliUsageError, formatHelp, parseArgs, runCli, type CliSpec } from './cliArgs';

const spec = {
  name: 'tool',
  version: '1.0.0',
  description: '説明',
  options: { verbose: { type: 'boolean', short: 'v', description: '詳細' } },
  commands: {
    export: {
      description: '出力する',
      options: {
        from: { type: 'string', description: '開始日', required: true },
        format: { type: 'string', short: 'f', description: '形式', choices: ['csv', 'xlsx'], default: 'csv' },
        limit: { type: 'number', short: 'n', description: '件数', integer: true, min: 1, max: 100, default: 10 },
        status: { type: 'string', short: 's', description: '状態', multiple: true },
        color: { type: 'boolean', description: '色', default: true },
        dryRun: { type: 'boolean', short: 'd', description: '検査のみ' },
      },
      positionals: [{ name: 'output', description: '出力先', required: true }, { name: 'extra', description: '追加' }],
      examples: ['tool export --from 2026-04-01 out.csv'],
    },
    import: { description: '取り込む', positionals: [{ name: 'files', description: 'ファイル', required: true, variadic: true }] },
  },
} as const satisfies CliSpec;
const run = (...argv: string[]) => parseArgs(spec, argv);
const error = (...argv: string[]) => { const r = run(...argv); if (r.kind !== 'error') throw new Error(`expected error: ${JSON.stringify(r)}`); return r.message; };

describe('cliArgs', () => {
  it('各種の書き方と既定値', () => {
    expect(run('export', '--from', '2026-04-01', 'out.csv')).toEqual({ kind: 'run', command: 'export', options: { verbose: false, from: '2026-04-01', format: 'csv', limit: 10, status: [], color: true, dryRun: false }, positionals: { output: 'out.csv', extra: undefined } });
    const r = run('export', '--from=2026-04-01', '-vd', '-f', 'xlsx', '-n5', '-s', 'a', '--status=b', '--no-color', 'out', 'more');
    expect(r).toMatchObject({ options: { verbose: true, dryRun: true, format: 'xlsx', limit: 5, status: ['a', 'b'], color: false }, positionals: { output: 'out', extra: 'more' } });
    expect(run('export', '--from', 'x', '--dry-run', 'o')).toMatchObject({ options: { dryRun: true } });
    expect(run('export', '--from', '', 'o')).toMatchObject({ options: { from: '' } }); // 空文字は値として渡せる
    expect(run('export', '--from=--x', 'o')).toMatchObject({ options: { from: '--x' } }); // = を使えば - で始まる値も渡せる
  });

  it('-- 以降と、- や負の数は位置引数として扱う', () => {
    expect(run('import', '--', '-v', '--help')).toMatchObject({ kind: 'run', positionals: { files: ['-v', '--help'] } });
    expect(run('import', '-', '-1')).toMatchObject({ positionals: { files: ['-', '-1'] } });
    const numeric = { name: 't', description: 'd', options: { offset: { type: 'number', description: 'o' } } } as const satisfies CliSpec;
    expect(parseArgs(numeric, ['--offset', '-3'])).toMatchObject({ options: { offset: -3 } });
    expect(parseArgs(numeric, [])).toMatchObject({ kind: 'run', options: {} }); // 省略した任意のオプションは未定義
  });

  it('使い方の誤りはメッセージとヘルプを返す', () => {
    expect(error('export', 'out')).toContain('--from は必須');
    expect(error('export', '--from', 'x')).toContain('<output> が必要');
    expect(error('export', '--from', 'x', 'a', 'b', 'c')).toContain('余分な引数');
    expect(error('export', '--from', 'x', '--unknown', 'o')).toContain('未定義のオプションです: --unknown');
    expect(error('export', '--from', 'x', '-z', 'o')).toContain('-z');
    expect(error('export', '--from')).toContain('値が必要');
    expect(error('export', '--from', '--dry-run', 'o')).toContain('値が必要');
    expect(error('export', '--from', 'x', '--from', 'y', 'o')).toContain('複数回');
    expect(error('export', '--from', 'x', '-f', 'pdf', 'o')).toContain('csv / xlsx');
    for (const n of ['abc', '1.5', '0', '101', '']) expect(error('export', '--from', 'x', `--limit=${n}`, 'o')).toMatch(/--limit/);
    expect(error('export', '--from', 'x', '--dry-run=true', 'o')).toContain('値は指定できません');
    expect(error('export', '--from', 'x', '--no-from', 'o')).toContain('未定義'); // --no- は真偽オプションだけ
    expect(error('deploy')).toContain('未定義のコマンド');
    expect(error('--verbose', 'export')).toContain('コマンドを先に');
    expect(error('import')).toContain('<files> が必要');
    expect(run('export', 'x').kind === 'error' && (run('export', 'x') as { text: string }).text).toContain('使い方: tool export');
  });

  it('ヘルプとバージョン', () => {
    expect(run()).toMatchObject({ kind: 'help' });
    expect(run('--version')).toEqual({ kind: 'version', text: '1.0.0' });
    const top = formatHelp(spec);
    expect(top).toContain('使い方: tool <コマンド> [オプション]');
    expect(top).toMatch(/export\s+出力する/);
    const help = run('export', '--help');
    expect(help.kind).toBe('help');
    const text = (help as { text: string }).text;
    expect(text).toBe(formatHelp(spec, 'export'));
    expect(text).toBe((run('help', 'export') as { text: string }).text);
    expect(text).toContain('使い方: tool export [オプション] <output> [extra]');
    expect(text).toContain('-f, --format <値>');
    expect(text).toContain('選択肢: csv / xlsx、既定: csv');
    expect(text).toContain('--dry-run');
    expect(text).toContain('--no-color で無効');
    expect(text).toContain('-v, --verbose'); // 全体のオプションも出る
    expect(text).toContain('tool export --from 2026-04-01 out.csv');
    expect(run('export', '--from', 'x', 'o', '-h').kind).toBe('help'); // 他の引数が不足していてもヘルプを優先
  });

  it('定義の誤りは TypeError（実行時の入力の誤りと区別する）', () => {
    const bad = (s: object) => () => parseArgs({ name: 't', description: 'd', ...s } as CliSpec, []);
    expect(bad({ options: { help: { type: 'boolean', description: 'x' } } })).toThrow(TypeError);
    expect(bad({ options: { a: { type: 'boolean', short: 'h', description: 'x' } } })).toThrow(TypeError);
    expect(bad({ options: { a: { type: 'boolean', short: 'x', description: 'x' }, b: { type: 'boolean', short: 'x', description: 'x' } } })).toThrow(TypeError);
    expect(bad({ options: { noCache: { type: 'boolean', description: 'x' } } })).toThrow(TypeError);
    expect(bad({ positionals: [{ name: 'a', description: 'x', variadic: true }, { name: 'b', description: 'x' }] })).toThrow(TypeError);
    expect(bad({ positionals: [{ name: 'a', description: 'x' }, { name: 'b', description: 'x', required: true }] })).toThrow(TypeError);
  });

  it('runCli: 終了コードと出力先', async () => {
    const io = () => { const out: string[] = [], err: string[] = []; return { out, err, stdout: (t: string) => out.push(t), stderr: (t: string) => err.push(t) }; };
    const a = io();
    expect(await runCli(spec, ['import', 'a.csv'], ({ positionals }, o) => { o.stdout(String(positionals.files)); }, a)).toBe(0);
    expect(a.out).toEqual(['a.csv']);
    const b = io();
    expect(await runCli(spec, ['import'], () => 0, b)).toBe(2);
    expect(b.out).toEqual([]);
    expect(b.err[0]).toContain('エラー: 引数 <files> が必要です');
    const c = io();
    expect(await runCli(spec, ['--help'], () => 0, c)).toBe(0);
    expect(c.out[0]).toContain('使い方');
    expect(await runCli(spec, ['import', 'x'], () => { throw new Error('接続できません'); }, io())).toBe(1);
    expect(await runCli(spec, ['import', 'x'], () => { throw new CliUsageError('日付が不正'); }, io())).toBe(2);
    expect(await runCli(spec, ['import', 'x'], async () => 3, io())).toBe(3);
  });
});
