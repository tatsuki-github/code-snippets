import { describe, expect, it } from 'vitest';
import { verifyDocumentFieldEvidence } from './docFieldEvidence';

const pages = [{ page: 1, text: '契約書\n開始日：2026-04-01\n通知期間：30日\n' }, { page: 2, text: '開始日：2026-02-30' }];
const date = { field: 'effective-date' as const, value: '2026-04-01', page: 1, quote: '開始日：2026-04-01' };
const notice = { field: 'notice-days' as const, value: '30', page: 1, quote: '通知期間：30日' };

describe('docFieldEvidence', () => {
  it('原文の引用と値が一致する抽出結果だけを通す（引用は返さず、項目・値・ページを返す）', () => {
    expect(verifyDocumentFieldEvidence(pages, [date, notice])).toEqual([
      { field: 'effective-date', value: '2026-04-01', page: 1 }, { field: 'notice-days', value: '30', page: 1 },
    ]);
  });
  it('引用が指定ページの原文に無ければ拒否する（別ページ・でっち上げ）', () => {
    expect(() => verifyDocumentFieldEvidence(pages, [{ ...date, page: 2 }])).toThrow('Missing or conflicting');
    expect(() => verifyDocumentFieldEvidence(pages, [{ ...notice, quote: '通知期間：45日' }])).toThrow('Missing or conflicting');
  });
  it('引用と値が食い違えば拒否する（モデルが値だけ書き換えた場合）', () => {
    expect(() => verifyDocumentFieldEvidence(pages, [{ ...date, value: '2026-05-01' }])).toThrow('does not match evidence');
    expect(() => verifyDocumentFieldEvidence(pages, [{ ...notice, value: '60' }])).toThrow('does not match evidence');
  });
  it('存在しない日付（2 月 30 日）は拒否する', () => {
    expect(() => verifyDocumentFieldEvidence(pages, [{ field: 'effective-date', value: '2026-02-30', page: 2, quote: '開始日：2026-02-30' }])).toThrow('does not match evidence');
  });
  it('同じ項目の重複・3 件以上・長すぎる引用・ページの重複は拒否する', () => {
    expect(() => verifyDocumentFieldEvidence(pages, [date, date])).toThrow('Missing or conflicting');
    expect(() => verifyDocumentFieldEvidence(pages, [date, notice, notice])).toThrow(TypeError);
    expect(() => verifyDocumentFieldEvidence([{ page: 1, text: 'x'.repeat(200) }], [{ ...date, quote: 'x'.repeat(121) }])).toThrow(TypeError);
    expect(() => verifyDocumentFieldEvidence([pages[0]!, pages[0]!], [])).toThrow('Invalid document extraction inventory');
  });
});
