import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (...args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', ...args], { encoding: 'utf8' });

describe('gpx-preview CLI', () => {
  it('サンプルを区間別の GeoJSON として標準出力に書き出す', () => {
    const result = run('samples/walk.gpx');
    expect(result.status).toBe(0);
    const preview = JSON.parse(result.stdout);
    expect(preview.type).toBe('FeatureCollection');
    expect(preview.features.map((feature: { properties: object }) => feature.properties)).toMatchObject([
      { source: 'route', ascentMeters: null },
      { source: 'track', ascentMeters: 7 },
      { source: 'track', ascentMeters: 0 },
    ]);
  });

  it('入力ファイルが開けない場合は標準出力を汚さず失敗する', () => {
    const result = run('samples/missing.gpx');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ENOENT');
    expect(result.stdout).toBe('');
  });
});
