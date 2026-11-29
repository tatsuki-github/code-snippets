import { describe, expect, it } from 'vitest';
import { readFastaReferenceStats } from './fastaReferenceStats';

const bytes = (s: string) => new TextEncoder().encode(s);
async function collect(...chunks: string[]) {
  const out = [];
  for await (const r of readFastaReferenceStats(chunks.map(bytes))) out.push(r);
  return out;
}

describe('fastaReferenceStats', () => {
  it('配列ごとに、塩基数・GC・GC 割合を数える（複数行の配列、ID は最初の空白まで）', async () => {
    const r = await collect('>seq1 説明 desc\nACGT\nGGCC\n>seq2\nacgt\n');
    expect(r[0]).toEqual({ id: 'seq1', bases: 8, called: 8, gc: 6, gcFraction: 0.75 });
    expect(r[1]).toMatchObject({ id: 'seq2', bases: 4, gc: 2, gcFraction: 0.5 });
  });
  it('N だけの配列は GC 割合を null にする（0 で割らない）。曖昧な塩基（R, Y など）は塩基数に入れるが GC の分母には入れない', async () => {
    const r = await collect('>a\nNNNN\n>b\nGGRR\n');
    expect(r[0]).toMatchObject({ bases: 4, called: 0, gcFraction: null });
    expect(r[1]).toMatchObject({ bases: 4, called: 2, gc: 2, gcFraction: 1 });
  });
  it('チャンクの切れ目が行の途中でも同じ結果になる', async () => {
    const r = await collect('>s', 'eq1\nAC', 'GT\n');
    expect(r).toEqual([{ id: 'seq1', bases: 4, called: 4, gc: 2, gcFraction: 0.5 }]);
  });
  it('空行は読み飛ばす。ID の重複・空の配列・ヘッダー前の配列・不正な文字・空の入力は拒否する', async () => {
    expect(await collect('>a\n\nAC\n\n')).toHaveLength(1);
    await expect(collect('>a\nAC\n>a\nGT\n')).rejects.toThrow('duplicate FASTA ID');
    await expect(collect('>a\n>b\nAC\n')).rejects.toThrow('Empty FASTA sequence: a');
    await expect(collect('ACGT\n')).rejects.toThrow('Invalid FASTA sequence');
    await expect(collect('>a\nACGU\n')).rejects.toThrow('Invalid FASTA sequence');
    await expect(collect('>\nACGT\n')).rejects.toThrow('Invalid or duplicate FASTA ID');
    await expect(collect('')).rejects.toThrow('Missing FASTA sequence');
  });
});
