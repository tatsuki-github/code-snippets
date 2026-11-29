import { describe, expect, it } from 'vitest';
import { selectVcfSnvs } from './vcfTargetSnv';

const bytes = (s: string) => new TextEncoder().encode(s);
const HEAD = '##fileformat=VCFv4.2\n##contig=<ID=chr1>\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n';
const row = (chrom: string, pos: number, ref: string, alt: string, filter = 'PASS') => `${chrom}\t${pos}\t.\t${ref}\t${alt}\t50\t${filter}\t.\n`;
async function collect(text: string, region = { contig: 'chr1', first: 90, last: 200 }, ...more: string[]) {
  const out = [];
  for await (const v of selectVcfSnvs([bytes(text), ...more.map(bytes)], region)) out.push(v);
  return out;
}

describe('vcfTargetSnv', () => {
  it('対象領域・PASS・一塩基置換（SNV）だけを取り出す', async () => {
    const r = await collect(HEAD + row('chr1', 100, 'A', 'G') + row('chr1', 170, 'A', 'G', 'q10') + row('chr2', 100, 'A', 'G') + row('chr1', 999, 'A', 'G'));
    expect(r).toEqual([{ contig: 'chr1', position: 100, ref: 'A', alt: 'G' }]);
  });
  it('複数の ALT は 1 つずつ（重複・REF と同じものは除く）。小文字は大文字にそろえる', async () => {
    const r = await collect(HEAD + row('chr1', 150, 'C', 'T,A,t,C') + row('chr1', 160, 'g', 'a'));
    expect(r).toEqual([
      { contig: 'chr1', position: 150, ref: 'C', alt: 'T' }, { contig: 'chr1', position: 150, ref: 'C', alt: 'A' }, { contig: 'chr1', position: 160, ref: 'G', alt: 'A' },
    ]);
  });
  it('挿入・欠失・複数塩基・参照が 1 塩基でない行は SNV ではないので除く', async () => {
    expect(await collect(HEAD + row('chr1', 100, 'A', 'AT') + row('chr1', 110, 'AT', 'A') + row('chr1', 120, 'A', '<DEL>') + row('chr1', 130, 'A', '*'))).toEqual([]);
  });
  it('領域の端（first・last ちょうど）は含む。チャンクの切れ目が行の途中でも同じ', async () => {
    const r = await collect(HEAD.slice(0, 40), { contig: 'chr1', first: 100, last: 150 }, HEAD.slice(40) + row('chr1', 100, 'A', 'G').slice(0, 5), row('chr1', 100, 'A', 'G').slice(5) + row('chr1', 150, 'A', 'C') + row('chr1', 151, 'A', 'C'));
    expect(r.map((v) => v.position)).toEqual([100, 150]);
  });
  it('VCF の宣言・列見出しが無い、位置が不正な行は拒否する', async () => {
    await expect(collect('chr1\t1\n')).rejects.toThrow('Missing VCF format');
    await expect(collect('##fileformat=VCFv4.2\n##x=y\n')).rejects.toThrow('Missing VCF column header');
    await expect(collect('##fileformat=VCFv4.2\nchr1\t1\t.\tA\tG\t.\tPASS\t.\n')).rejects.toThrow('Missing VCF column header');
    await expect(collect(HEAD + 'chr1\t0\t.\tA\tG\t50\tPASS\t.\n')).rejects.toThrow('Invalid VCF row');
    await expect(collect(HEAD + 'chr1\tabc\t.\tA\tG\t50\tPASS\t.\n')).rejects.toThrow('Invalid VCF row');
    await expect(collect(HEAD + 'chr1\t5\t.\tA\n')).rejects.toThrow('Invalid VCF row');
  });
  it('領域の指定が不正（位置 0・逆順・名前なし）なら拒否する', async () => {
    for (const region of [{ contig: 'chr1', first: 0, last: 5 }, { contig: 'chr1', first: 10, last: 5 }, { contig: '', first: 1, last: 5 }])
      await expect(collect(HEAD, region)).rejects.toThrow(RangeError);
  });
});
