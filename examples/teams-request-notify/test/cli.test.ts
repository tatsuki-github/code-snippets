import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('teams-request-notify CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', 'src/cli.ts', 'samples/scenario.json',
    ], { encoding: 'utf8', timeout: 8000 });
    expect(result.status, result.stderr).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.accepted).toBe(true);
    expect(output.attempts).toHaveLength(1);
    expect(output.attempts[0]).toMatchObject({
      method: 'POST', redirect: 'error', payload: {
        type: 'message',
        attachments: [{
          contentType: 'application/vnd.microsoft.card.adaptive', contentUrl: null,
          content: {
            type: 'AdaptiveCard', version: '1.2',
            body: [
              { type: 'TextBlock', text: '新しい申請' },
              { type: 'RichTextBlock', inlines: [{ type: 'TextRun', text: 'REQ-1042' }] },
              { type: 'RichTextBlock', inlines: [{ type: 'TextRun', text: '備品の購入申請。申請者の記入例は [確認](https://untrusted.example) です。' }] },
            ],
            actions: [{ type: 'Action.OpenUrl', url: 'https://requests.example.com/requests/REQ-1042' }],
          },
        }],
      },
    });
  });
});
