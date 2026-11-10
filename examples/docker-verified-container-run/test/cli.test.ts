import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { runVerifiedContainer } from '../src/lib/dockerVerifiedContainerRun';

it('CLI のサンプルが期待どおりの結果を返す', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/scenario.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    "stdout": "fixture output",
    "calls": [
      "create",
      "inspect",
      "start",
      "rm"
    ]
  });
});

it('異常な入力はエラーで終了する', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'samples/rejected.json'], {
    encoding: 'utf8', timeout: 10_000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr).toContain("Docker isolation check failed: network");
});

it('コンテナの開始処理で失敗しても同じIDで削除する', async () => {
  const { job, inspect } = JSON.parse(await readFile('samples/scenario.json', 'utf8'));
  const id = 'a'.repeat(64);
  const calls: string[][] = [];
  await expect(runVerifiedContainer(job, [job.image], async (argv) => {
    calls.push(argv);
    if (argv[0] === 'create') return id;
    if (argv[0] === 'inspect') return JSON.stringify([{ ...inspect, Id: id }]);
    if (argv[0] === 'start') throw new Error('Docker start failed');
    return id;
  })).rejects.toThrow('Docker start failed');
  expect(calls.at(-1)).toEqual(['rm', '--force', '--volumes', id]);
});
