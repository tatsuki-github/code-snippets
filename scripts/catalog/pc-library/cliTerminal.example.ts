import { CliError, EXIT, Progress, createColors, createPrompter, generateCompletion, renderTable, runMain, supportsColor } from './cliTerminal';

const c = createColors(supportsColor()); // NO_COLOR・パイプ・TERM=dumb では自動で色なし
await runMain(async () => {
  const prompter = createPrompter();
  const name = await prompter.ask('名前', { default: 'world', validate: (v) => (v.length > 20 ? '20 文字以内で' : null) });
  const ok = await prompter.confirm(`${name} に挨拶しますか`, { default: true }); // 非対話（入力が終わった）ときは既定値
  prompter.close();
  if (!ok) throw new CliError('中止しました', EXIT.FAILURE, '--yes で確認を省略できます');
  console.log(c.green(`こんにちは、${name}`));
  console.log(renderTable([['りんご', 120], ['みかん', 80]], { header: ['品名', '価格'], align: ['left', 'right'] }));
  const progress = new Progress({ total: 100, label: '処理中' }); // TTY は 1 行を書き換え、ログでは 10% ごとに 1 行
  for (let i = 0; i <= 100; i += 5) progress.update(i);
  progress.finish();
  console.log(generateCompletion('bash', { name: 'mytool', commands: [{ name: 'build', options: ['--watch'] }, { name: 'test' }] }).slice(0, 60));
}, { name: 'mytool' }); // 例外は 1 行のメッセージと終了コードに。| head で閉じられても静かに終わる
