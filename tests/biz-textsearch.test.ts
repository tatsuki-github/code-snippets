import { describe, expect, it } from 'vitest';
import { TextIndex, tokenize } from '../scripts/catalog/biz-library/textSearch';

describe('textSearch', () => {
  it('tokenize: 全角半角・大文字小文字をそろえ、日本語は 2-gram、英数字は単語', () => {
    expect(tokenize('ＡＢＣ 返金手続き')).toEqual(['abc', '返金', '金手', '手続', '続き']);
    expect(tokenize('愛')).toEqual(['愛']);
    expect(tokenize('A、B。')).toEqual(['a', 'b']);
    expect(tokenize('')).toEqual([]);
  });
  it('語の途中の一致・言い換え（返金の手順 ↔ 返金手続き）を拾い、無関係な文書は返さない', () => {
    const ix = new TextIndex<string>();
    ix.add('refund', '返金依頼を受けたら本人確認を行い、返金手続きを進めます。', 'a');
    ix.add('cancel', '解約は契約者本人のみ受け付けます。', 'b');
    ix.add('hours', '営業時間は平日9時から18時です。', 'c');
    const r = ix.search('返金の手順');
    expect(r.map((h) => h.id)).toEqual(['refund']);
    expect(ix.search('まったく関係ないxyz')).toEqual([]);
    expect(ix.search('')).toEqual([]);
  });
  it('より多くの語に一致する文書が上位。add の置き換え・remove・filter・limit が効く', () => {
    const ix = new TextIndex<{ t: string }>();
    ix.add('1', 'クレジットカードの再発行は本人確認が必要です', { t: 'x' });
    ix.add('2', 'カードの紛失時はカードを停止します', { t: 'y' });
    expect(ix.search('カード紛失 停止')[0]!.id).toBe('2');
    ix.add('2', '別の内容になりました', { t: 'y' });
    expect(ix.search('カード紛失 停止').map((h) => h.id)).toEqual(['1']);
    expect(ix.search('カード', { filter: (m) => m.t === 'y' })).toEqual([]);
    ix.remove('1');
    expect(ix.size).toBe(1);
    expect(ix.ids()).toEqual(['2']);
    expect(ix.search('カード')).toEqual([]);
    ix.add('3', 'あいうえお'.repeat(1), { t: 'z' });
    expect(ix.search('あい', { limit: 0 })).toEqual([]);
  });
  it('大量の文書でも実用的な速さ（1 万件・検索 1 ms 台〜）', () => {
    const ix = new TextIndex<number>();
    for (let i = 0; i < 10_000; i++) ix.add(String(i), `手順${i} お客様対応のマニュアルです。${i % 7 === 0 ? '返金に関する記述' : '一般的な記述'}`, i);
    const t0 = performance.now();
    const r = ix.search('返金の手順');
    expect(r.length).toBe(5);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
