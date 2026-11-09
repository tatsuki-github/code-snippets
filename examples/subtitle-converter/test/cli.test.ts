import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('subtitle-converter CLI', () => {
  let dir: string;
  let input: string;
  let output: string;
  const run = (...options: string[]) => spawnSync(process.execPath, [
    '--import', 'tsx', 'src/cli.ts', input, output, ...options,
  ], { encoding: 'utf8' });

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'subtitle-converter-'));
    input = join(dir, 'input.srt');
    output = join(dir, 'output.vtt');
    writeFileSync(input, readFileSync('samples/captions.srt'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('変換結果を UTF-8 で保存し、前倒しで変更した件数を出力する', () => {
    const result = run('--offset-ms=-500');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('出力 2 件（除外 1 件、開始を 0 ms に補正 1 件）');
    expect(readFileSync(output, 'utf8')).toBe(
      'WEBVTT\n\n2\n00:00:00.000 --> 00:00:00.750\n字幕の例 &amp; &lt;案内&gt;\nשלום\n\n3\n00:00:00.250 --> 00:00:01.750\n次の字幕\n',
    );
  });

  it('明示指定した Shift_JIS を読み込み、不正な UTF-8 では出力しない', () => {
    writeFileSync(input, Buffer.concat([
      Buffer.from('1\r\n00:00:01,000 --> 00:00:02,000\r\n'),
      Buffer.from([0x82, 0xa0]), // Shift_JIS の「あ」
    ]));
    expect(run().status).toBe(1);
    expect(existsSync(output)).toBe(false);
    expect(run('--encoding=shift_jis').status).toBe(0);
    expect(readFileSync(output, 'utf8')).toContain('\nあ\n');
  });

  it('不正な SRT を行番号つきで拒否し、ファイルを作らない', () => {
    writeFileSync(input, '1\n時刻エラー\n字幕');
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('行 2');
    expect(existsSync(output)).toBe(false);
  });

  it('同名の出力ファイルを上書きしない', () => {
    writeFileSync(output, '前回のファイル');
    expect(run().status).toBe(1);
    expect(readFileSync(output, 'utf8')).toBe('前回のファイル');
  });
});
