import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (path: string) => spawnSync(process.execPath, [
  '--import', 'tsx', 'src/cli.ts', path,
], { encoding: 'utf8' });

describe('line-menu-tabs CLI', () => {
  it('連携シナリオから期待する結果を返す', () => {
    const result = run('samples/scenario.json');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual([
      {
        "action": {
          "type": "richmenuswitch",
          "richMenuAliasId": "book",
          "data": "tab=book"
        },
        "write": {
          "path": "/v2/bot/richmenu/alias",
          "body": {
            "richMenuAliasId": "book",
            "richMenuId": "richmenu-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
          }
        }
      },
      {
        "action": {
          "type": "richmenuswitch",
          "richMenuAliasId": "help",
          "data": "tab=help"
        },
        "write": {
          "path": "/v2/bot/richmenu/alias/help",
          "body": {
            "richMenuId": "richmenu-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
          }
        }
      },
      {
        "action": {
          "type": "richmenuswitch",
          "richMenuAliasId": "keep",
          "data": "tab=keep"
        },
        "write": null
      }
    ]);
  });

  it('ファイルが開けない場合は結果を出さずに失敗する', () => {
    const result = run('samples/missing.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
