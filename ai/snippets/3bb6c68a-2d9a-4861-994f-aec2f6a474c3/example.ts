import { runCli, CliUsageError, type CliSpec } from './cliArgs';

const spec = {
  name: 'orders',
  version: '1.2.0',
  description: '受注データの出力・取り込みを行う運用ツール。',
  options: { verbose: { type: 'boolean', short: 'v', description: '詳細なログを出す' } },
  commands: {
    export: {
      description: '受注を CSV / Excel で出力する。',
      options: {
        from: { type: 'string', description: '開始日（YYYY-MM-DD）', required: true, placeholder: '日付' },
        format: { type: 'string', short: 'f', description: '出力形式', choices: ['csv', 'xlsx'], default: 'csv' },
        limit: { type: 'number', short: 'n', description: '最大件数', integer: true, min: 1, max: 100000, default: 1000 },
        status: { type: 'string', description: '対象の状態', multiple: true },
      },
      positionals: [{ name: 'output', description: '出力先のファイル', required: true }],
      examples: ['orders export --from 2026-04-01 -f xlsx out.xlsx', 'orders export --from 2026-04-01 --status paid --status shipped out.csv'],
    },
    import: { description: '受注を取り込む。', options: { dryRun: { type: 'boolean', description: '登録せずに検査だけ行う' } }, positionals: [{ name: 'files', description: '取り込むファイル', required: true, variadic: true }] },
  },
} as const satisfies CliSpec;

// 入口（bin）。process に触れるのはここだけにすると、handler をそのままテストできる
const code = await runCli(spec, process.argv.slice(2), async ({ command, options, positionals }, io) => {
  if (command === 'export') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(options.from))) throw new CliUsageError('--from は YYYY-MM-DD で指定してください'); // 終了コード 2
    if (options.verbose) io.stderr(`出力先: ${positionals.output}`); // ログは標準エラーへ（標準出力はパイプで渡す結果だけにする）
    io.stdout(`${options.limit} 件まで ${options.format} で出力しました`);
    return 0;
  }
  io.stdout(`${(positionals.files as string[]).length} 個のファイルを${options.dryRun ? '検査' : '取り込み'}しました`);
  return 0;
}, { stdout: (t) => console.log(t), stderr: (t) => console.error(t) });
process.exitCode = code;
