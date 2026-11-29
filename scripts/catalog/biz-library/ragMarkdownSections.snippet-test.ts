import { describe, expect, it } from 'vitest';
import { chunkRagMarkdown } from './ragMarkdownSections';

const doc = ['# 製品マニュアル', '概要の説明。', '', '## インストール', '手順 1 の説明。', '', '### Linux', 'apt で入れる。', '', '## 設定', '設定の説明。'].join('\n');

describe('chunkRagMarkdown（見出しの階層つきの分割）', () => {
  it('見出しごとに分け、各チャンクに見出しの階層（親から順）を付ける', () => {
    const r = chunkRagMarkdown(doc, 200, 0);
    expect(r.map((c) => [c.headings, c.text])).toEqual([
      [['製品マニュアル'], '概要の説明。'],
      [['製品マニュアル', 'インストール'], '手順 1 の説明。'],
      [['製品マニュアル', 'インストール', 'Linux'], 'apt で入れる。'],
      [['製品マニュアル', '設定'], '設定の説明。'],
    ]);
  });
  it('チャンクの位置は元の文書上の位置と一致する（slice で同じ文字列が取れる）', () => {
    for (const c of chunkRagMarkdown(doc, 200, 0)) expect(doc.slice(c.start, c.end)).toBe(c.text);
  });
  it('同じ階層・上の階層の見出しが来たら、下の階層は外れる（## 設定 の後に ### が無い）', () => {
    const r = chunkRagMarkdown('# A\n## B\nb\n## C\nc\n# D\nd\n', 200, 0);
    expect(r.map((c) => c.headings)).toEqual([['A', 'B'], ['A', 'C'], ['D']]);
  });
  it('コードブロックの中の # は見出しにしない（``` と ~~~ の両方・閉じの条件）', () => {
    const md = '# 手順\n```bash\n# これはコメント\necho hi\n```\n続き\n';
    const r = chunkRagMarkdown(md, 200, 0);
    expect(r).toHaveLength(1);
    expect(r[0]!.headings).toEqual(['手順']);
    expect(r[0]!.text).toContain('# これはコメント');
    const tilde = chunkRagMarkdown('# T\n~~~\n# x\n~~~\n', 200, 0);
    expect(tilde.map((c) => c.headings)).toEqual([['T']]);
    // 開きより短い・文字が違う ``` は閉じにならない
    const notClosed = chunkRagMarkdown('# T\n````\n```\n# 中\n````\n', 200, 0);
    expect(notClosed.map((c) => c.headings)).toEqual([['T']]);
  });
  it('見出しの末尾の # と空白を取り除く。見出しの前に本文があれば見出しなしのチャンク', () => {
    expect(chunkRagMarkdown('# 題 ##\n本文', 200, 0)[0]!.headings).toEqual(['題']);
    expect(chunkRagMarkdown('前置き\n# 題\n本文', 200, 0).map((c) => c.headings)).toEqual([[], ['題']]);
  });
  it('長い節は maxChars で分割され、分割されたチャンクも同じ見出しを持つ', () => {
    const long = '# 長い節\n' + '文です。'.repeat(60);
    const r = chunkRagMarkdown(long, 50, 0);
    expect(r.length).toBeGreaterThan(2);
    expect(r.every((c) => c.headings[0] === '長い節' && c.text.length <= 50)).toBe(true);
  });
  it('見出しだけの文書・空の文書・インデント 4 つ以上（コードブロック扱い）は見出しにしない', () => {
    expect(chunkRagMarkdown('# 見出しだけ\n', 200, 0)).toEqual([]);
    expect(chunkRagMarkdown('', 200, 0)).toEqual([]);
    expect(chunkRagMarkdown('    # 見出しではない\n本文\n', 200, 0)[0]!.headings).toEqual([]);
  });
  it('不正な設定は RangeError', () => {
    expect(() => chunkRagMarkdown(doc, 5)).toThrow(RangeError);
    expect(() => chunkRagMarkdown(doc, 100, 60)).toThrow(RangeError);
    expect(() => chunkRagMarkdown(doc, 100, -1)).toThrow(RangeError);
    expect(() => chunkRagMarkdown('x'.repeat(2_000_001), 100)).toThrow(RangeError);
  });
});
