import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('line-works-task-intake CLI', () => {
  it('連携シナリオから期待する結果を返す', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      "domainId": 40029600,
      "userId": "fixture-user",
      "channelId": "fixture-room",
      "issuedTime": "2026-09-21T12:00:00.000Z",
      "text": "見積書を確認する"
    });
  });

  it('ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
