import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('s3-media-multipart CLI', () => {
  it('サンプルの出力と終了コードが一致する', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      "parts": [
        {
          "partNumber": 1,
          "start": 0,
          "endExclusive": 5242880
        },
        {
          "partNumber": 2,
          "start": 5242880,
          "endExclusive": 10485760
        },
        {
          "partNumber": 3,
          "start": 10485760,
          "endExclusive": 12583112
        }
      ],
      "signedPart": {
        "host": "examplebucket.s3.amazonaws.com",
        "path": "/video/demo.mp4",
        "number": "2",
        "uploadId": "example+/=upload",
        "signed": true
      },
      "completion": [
        {
          "PartNumber": 1,
          "ETag": "\"opaque-1\""
        },
        {
          "PartNumber": 2,
          "ETag": "\"opaque-2\""
        },
        {
          "PartNumber": 3,
          "ETag": "\"opaque-3\""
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
