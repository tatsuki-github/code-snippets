import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const args = ["samples/games.json"];
const run = (...inputs: string[]) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', ...inputs,
], { encoding: 'utf8' });

describe('chess-rank CLI', () => {
  it('サンプルを処理して期待する結果を返す', () => {
    const result = run(...args);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual([
      {
        "rank": 1,
        "player": "A",
        "points": 1.5,
        "sonnebornBerger": 0.5,
        "played": 2
      },
      {
        "rank": 1,
        "player": "D",
        "points": 1.5,
        "sonnebornBerger": 0.5,
        "played": 2
      },
      {
        "rank": 3,
        "player": "C",
        "points": 1,
        "sonnebornBerger": 1.5,
        "played": 2
      },
      {
        "rank": 4,
        "player": "B",
        "points": 0,
        "sonnebornBerger": 0,
        "played": 2
      }
    ]);
  });

  it('入力が開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing-input', ...args.slice(1));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
