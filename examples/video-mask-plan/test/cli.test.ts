import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const args = ["samples/masks.json"];
const run = (...inputs: string[]) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', ...inputs,
], { encoding: 'utf8' });

describe('video-mask-plan CLI', () => {
  it('サンプルを処理して期待する結果を返す', () => {
    const result = run(...args);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toEqual("setpts=PTS-STARTPTS,drawbox=x=8:y=8:w=16:h=16:color=black:t=fill:enable='gte(t,0.500)*lt(t,1.500)'\n");
  });

  it('入力が開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing-input', ...args.slice(1));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
