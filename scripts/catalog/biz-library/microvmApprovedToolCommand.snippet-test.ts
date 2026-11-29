import { describe, expect, it } from 'vitest';
import { chooseSandboxTool } from './microvmApprovedToolCommand';

const tools = [{ id: 'lint', bin: '/usr/bin/eslint', fixedArgs: ['--no-eslintrc', '--format', 'json'] }, { id: 'bad', bin: 'relative/bin', fixedArgs: [] }];

describe('microvmApprovedToolCommand', () => {
  it('承認済みツールの固定の引数に、入力ファイルのパスを足したコマンドを返す（sudo なし・作業場所固定）', () => {
    expect(chooseSandboxTool(tools, { tool: 'lint', artifact: 'report_1' })).toEqual({
      cmd: '/usr/bin/eslint', args: ['--no-eslintrc', '--format', 'json', '/job/input/report_1'], cwd: '/job', sudo: false,
    });
  });
  it('承認一覧にないツール・実行ファイルが絶対パスでないツールは拒否する', () => {
    expect(() => chooseSandboxTool(tools, { tool: 'rm', artifact: 'a' })).toThrow('not approved');
    expect(() => chooseSandboxTool(tools, { tool: 'bad', artifact: 'a' })).toThrow('not approved');
  });
  it('入力名は英小文字で始まる安全な文字だけ（パス移動や引数の注入を拒否）', () => {
    for (const artifact of ['../x', 'a/b', '--help', 'A', '1a', 'a b', '', 'a'.repeat(65)]) expect(() => chooseSandboxTool(tools, { tool: 'lint', artifact }), artifact).toThrow('Invalid sandbox tool input');
  });
  it('ツール ID が重複した一覧は拒否する（どちらを使うか曖昧）', () => {
    expect(() => chooseSandboxTool([tools[0]!, tools[0]!], { tool: 'lint', artifact: 'a' })).toThrow('Invalid');
  });
  it('固定の引数は、呼び出しごとに新しい配列（元の定義を書き換えない）', () => {
    const r = chooseSandboxTool(tools, { tool: 'lint', artifact: 'a' });
    r.args.push('x');
    expect(tools[0]!.fixedArgs).toHaveLength(3);
  });
});
