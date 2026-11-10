import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('sqs-batch-recovery CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', 'src/cli.ts', 'samples/scenario.json',
    ], { encoding: 'utf8', timeout: 8000 });
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      standard: { updatedCustomers: ['C-012', 'C-042'], batchItemFailures: [{ itemIdentifier: 'msg-002' }] },
      fifo: { updatedCustomers: ['C-012'], batchItemFailures: [{ itemIdentifier: 'msg-002' }, { itemIdentifier: 'msg-003' }] },
    });
  });
});
