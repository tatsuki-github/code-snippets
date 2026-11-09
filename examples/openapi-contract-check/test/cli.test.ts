import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (after: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', 'samples/before.json', after,
], { encoding: 'utf8' });

describe('openapi-contract-check CLI', () => {
  it('差分がなければ空配列と終了コード 0 を返す', () => {
    const result = run('samples/before.json');
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual([]);
  });

  it('契約の変更を JSON と終了コード 1 で返す', () => {
    const result = run('samples/after.json');
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout)).toEqual([
      { operation: 'GET /orders', code: 'parameter-now-required', detail: 'header x-store' },
      { operation: 'POST /orders', code: 'body-now-required' },
      { operation: 'POST /orders', code: 'success-status-removed', detail: '201' },
      { operation: 'GET /orders/export', code: 'operation-removed' },
    ]);
  });

  it('入力エラーを終了コード 2 で区別する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
