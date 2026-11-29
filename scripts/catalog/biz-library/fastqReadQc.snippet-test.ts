import { describe, expect, it } from 'vitest';
import { summarizeFastqReads } from './fastqReadQc';

const bytes = (s: string) => new TextEncoder().encode(s);
const run = (...chunks: string[]) => summarizeFastqReads(chunks.map(bytes));

describe('fastqReadQc', () => {
  it('リード数・塩基数・Q30 以上の塩基数と割合を数える（品質は Phred+33）', async () => {
    // 'I' = Q40、'!' = Q0、'?' = Q30（ちょうど）、'>' = Q29
    expect(await run('@r1\nACGT\n+\nIIII\n@r2\nACGT\n+r2\n!!?>\n')).toEqual({ reads: 2, bases: 8, q30: 5, q30Fraction: 5 / 8 });
  });
  it('チャンクの切れ目が行の途中でも同じ結果になる', async () => {
    expect(await run('@r1\nAC', 'GT\n+\nII', 'II\n')).toMatchObject({ reads: 1, bases: 4, q30: 4 });
  });
  it('リードが 0 件なら割合は null', async () => {
    expect(await run('')).toEqual({ reads: 0, bases: 0, q30: 0, q30Fraction: null });
  });
  it('4 行にそろわない（途中で終わる）入力は拒否する', async () => {
    await expect(run('@r1\nACGT\n+\n')).rejects.toThrow('Truncated FASTQ record');
  });
  it('ヘッダー・塩基・区切り・品質の形式違い、品質と塩基の長さの違いは拒否する', async () => {
    await expect(run('r1\nACGT\n+\nIIII\n')).rejects.toThrow('Invalid FASTQ record');
    await expect(run('@r1\nACGU\n+\nIIII\n')).rejects.toThrow('Invalid FASTQ record');
    await expect(run('@r1\nACGT\n-\nIIII\n')).rejects.toThrow('Invalid FASTQ record');
    await expect(run('@r1\nACGT\n+other\nIIII\n')).rejects.toThrow('Invalid FASTQ record');
    await expect(run('@r1\nACGT\n+\nIII\n')).rejects.toThrow('Invalid FASTQ record');
    await expect(run('@r1\nACGT\n+\nII I\n')).rejects.toThrow('Invalid FASTQ record');
  });
});
