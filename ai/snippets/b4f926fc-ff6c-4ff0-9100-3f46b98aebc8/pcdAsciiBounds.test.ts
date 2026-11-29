import { describe, expect, it } from 'vitest';
import { measurePcdAscii } from './pcdAsciiBounds';

const bytes = (s: string) => new TextEncoder().encode(s);
const head = (over: Record<string, string> = {}) => [
  '# .PCD v0.7', 'VERSION ' + (over.version ?? '0.7'), 'FIELDS ' + (over.fields ?? 'x y z'), 'SIZE ' + (over.size ?? '4 4 4'), 'TYPE F F F', 'COUNT 1 1 1',
  'WIDTH ' + (over.width ?? '3'), 'HEIGHT 1', 'VIEWPOINT 0 0 0 1 0 0 0', 'POINTS ' + (over.points ?? '3'), 'DATA ' + (over.data ?? 'ascii'),
].join('\n') + '\n';
const run = (text: string, ...more: string[]) => measurePcdAscii([bytes(text), ...more.map(bytes)]);

describe('pcdAsciiBounds', () => {
  it("点数と、座標の最小・最大（x, y, z）を求める", async () => {
    expect(await run(head() + '1 2 3\n-1 5 0\n4 -2 7\n')).toEqual({ points: 3, missing: 0, bounds: { min: [-1, -2, 0], max: [4, 5, 7] } });
  });
  it('NaN の点（欠測）は範囲に含めず、数だけ数える。全部が欠測なら bounds は null', async () => {
    expect(await run(head() + '1 2 3\nnan nan nan\n0 0 0\n')).toMatchObject({ points: 3, missing: 1, bounds: { min: [0, 0, 0], max: [1, 2, 3] } });
    expect(await run(head({ points: '1', width: '1' }) + 'nan nan nan\n')).toEqual({ points: 1, missing: 1, bounds: null });
  });
  it('座標以外の列があっても、x・y・z の列だけを使う。チャンクの切れ目が途中でも同じ', async () => {
    const r = await run(head({ fields: 'intensity x y z', size: '4 4 4 4', points: '1', width: '1' }).replace('TYPE F F F', 'TYPE F F F F').replace('COUNT 1 1 1', 'COUNT 1 1 1 1') + '99 1 2 3\n');
    expect(r.bounds).toEqual({ min: [1, 2, 3], max: [1, 2, 3] });
    expect(await run(head() + '1 2 ', '3\n4 5 6\n7 8 9\n')).toMatchObject({ points: 3 });
  });
  it('点数がヘッダーと合わない（足りない・多い）・各行の列数が違う場合は拒否する', async () => {
    await expect(run(head() + '1 2 3\n4 5 6\n')).rejects.toThrow('Incomplete PCD point data');
    await expect(run(head() + '1 2 3\n4 5 6\n7 8 9\n1 1 1\n')).rejects.toThrow('Invalid PCD point count or width');
    await expect(run(head() + '1 2\n4 5 6\n7 8 9\n')).rejects.toThrow('Invalid PCD point count or width');
  });
  it('バイナリ形式・未対応の版・x/y/z のない列・幅×高さ≠点数・ヘッダーの重複は拒否する', async () => {
    await expect(run(head({ data: 'binary' }))).rejects.toThrow('Unsupported PCD layout');
    await expect(run(head({ version: '0.5' }))).rejects.toThrow('Unsupported PCD layout');
    await expect(run(head({ fields: 'x y w' }))).rejects.toThrow('Missing PCD coordinate fields');
    await expect(run(head({ width: '2' }))).rejects.toThrow('Invalid PCD dimensions');
    await expect(run('VERSION 0.7\nVERSION 0.7\n')).rejects.toThrow('Unexpected or duplicate PCD header key');
  });
  it('数値でない座標・無限大は拒否する', async () => {
    await expect(run(head({ points: '1', width: '1' }) + 'abc 2 3\n')).rejects.toThrow('Invalid PCD coordinate');
    await expect(run(head({ points: '1', width: '1' }) + 'inf 2 3\n')).rejects.toThrow('Invalid PCD coordinate');
  });
});
