import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('terraform-plan-review CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(1);
    expect(JSON.parse(result.stdout)).toEqual({
      "requiresReview": true,
      "findings": [
        {
          "reason": "replace",
          "address": "aws_instance.worker"
        },
        {
          "reason": "delete",
          "address": "aws_s3_bucket.legacy"
        },
        {
          "reason": "forget",
          "address": "aws_cloudwatch_log_group.external"
        }
      ]
    });
  });

  it('入力ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
