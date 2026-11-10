import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('http-media-range CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', 'src/cli.ts', 'samples/scenario.json',
    ], { encoding: 'utf8', timeout: 8000 });
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual([
      { method: 'HEAD', status: 200, contentLength: '8', contentRange: null, bodyHex: '' },
      { method: 'GET', status: 206, contentLength: '2', contentRange: 'bytes 1-2/8', bodyHex: 'c3a9' },
      { method: 'GET', status: 206, contentLength: '5', contentRange: 'bytes 3-7/8', bodyHex: 'f09f99825a' },
      { method: 'GET', status: 416, contentLength: '0', contentRange: 'bytes */8', bodyHex: '' },
      { method: 'GET', status: 200, contentLength: '8', contentRange: null, bodyHex: '41c3a9f09f99825a' },
    ]);
  });
});
