import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const args = ["samples/wall.json"];
const run = (...inputs: string[]) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', ...inputs,
], { encoding: 'utf8' });

describe('wallpaper-crop CLI', () => {
  it('サンプルを処理して期待する結果を返す', () => {
    const result = run(...args);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual({
      "x": 1000,
      "y": 0,
      "width": 500,
      "height": 1000
    });
  });

  it('入力が開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing-input', ...args.slice(1));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
