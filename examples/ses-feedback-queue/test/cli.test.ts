import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('ses-feedback-queue CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual([
      {
        "kind": "suppress",
        "reason": "permanent-bounce",
        "messageId": "msg-1",
        "feedbackId": "fb-1",
        "recipients": [
          "Bad@example.net"
        ]
      },
      {
        "kind": "suppress",
        "reason": "complaint",
        "messageId": "msg-2",
        "feedbackId": "fb-2",
        "recipients": [
          "one@example.net"
        ]
      },
      {
        "kind": "review",
        "reason": "ambiguous-recipients",
        "messageId": "msg-3",
        "feedbackId": "fb-3"
      },
      {
        "kind": "ignore",
        "messageId": "msg-4"
      }
    ]);
  });

  it('入力ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
