import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('salesforce-bulk-sync CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      "jobId": "750000000000000AAA",
      "calls": [
        {
          "method": "POST",
          "path": "/services/data/v66.0/jobs/ingest",
          "body": "{\"object\":\"Account\",\"operation\":\"upsert\",\"externalIdFieldName\":\"CRM_Key__c\",\"contentType\":\"CSV\",\"lineEnding\":\"LF\"}"
        },
        {
          "method": "PUT",
          "path": "/services/data/v66.0/jobs/ingest/750000000000000AAA/batches",
          "body": "CRM_Key__c,Name\n0007,\"営業, 第一\"\n-EU2,Example Group\n"
        },
        {
          "method": "PATCH",
          "path": "/services/data/v66.0/jobs/ingest/750000000000000AAA",
          "body": "{\"state\":\"UploadComplete\"}"
        }
      ]
    });
  });

  it('入力ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
