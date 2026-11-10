import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { resumeWorkflowCheckpoint } from '../src/lib/workflowReplayCheckpoint';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "reuse": [
      {
        "id": "source",
        "attempt": 1,
        "digest": "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
      }
    ],
    "remaining": [
      "summary",
      "publish"
    ],
    "ready": [
      "summary"
    ]
  });
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Checkpoint has incomplete dependencies");
});

it('保存後に内容が変わった成果物を再利用しない', () => {
  const steps = [{ id: 'source', needs: [] }];
  const saved = { definition: 'v1', completed: [{ id: 'source', attempt: 1, digest: 'sha256:' + 'a'.repeat(64) }] };
  const current = new Map([['source', 'sha256:' + 'b'.repeat(64)]]);
  expect(() => resumeWorkflowCheckpoint(steps, 'v1', saved, current)).toThrow('Checkpoint artifact digest mismatch');
});
