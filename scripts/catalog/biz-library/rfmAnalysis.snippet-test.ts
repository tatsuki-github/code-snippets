import { describe, expect, it } from 'vitest';
import { RfmError, rfmAnalysis, type Customer } from './rfmAnalysis';

const five: Customer[] = [
  { id: 'A', lastPurchase: '2026-05-28', frequency: 24, monetary: 480_000 },
  { id: 'B', lastPurchase: '2026-05-10', frequency: 12, monetary: 150_000 },
  { id: 'C', lastPurchase: '2026-03-01', frequency: 6, monetary: 60_000 },
  { id: 'D', lastPurchase: '2025-11-20', frequency: 3, monetary: 30_000 },
  { id: 'E', lastPurchase: '2025-06-01', frequency: 1, monetary: 8_000 },
];

describe('rfmAnalysis', () => {
  it('顧客どうしの順位で、R（最近買った人ほど高い）・F・M を 1〜5 点に分ける', () => {
    const r = rfmAnalysis(five, '2026-06-01');
    expect(r.map((x) => x.score)).toEqual(['555', '444', '333', '222', '111']);
    expect(r[0]).toMatchObject({ recencyDays: 4, r: 5, f: 5, m: 5 });
  });
  it('セグメント: 優良・要フォロー・休眠', () => {
    expect(rfmAnalysis(five, '2026-06-01').map((x) => x.segment)).toEqual(['champion', 'champion', 'needs-attention', 'hibernating', 'hibernating']);
  });
  it('新規（最近 1 回だけ）・見込み（最近で 2〜3 回）・離反の恐れ（昔は多く買った）・安定（常連）', () => {
    const cs: Customer[] = [
      { id: 'new', lastPurchase: '2026-05-31', frequency: 1, monetary: 5_000 },
      { id: 'pot', lastPurchase: '2026-05-30', frequency: 3, monetary: 20_000 },
      { id: 'loy', lastPurchase: '2026-05-20', frequency: 30, monetary: 10_000 },
      { id: 'risk', lastPurchase: '2025-01-01', frequency: 20, monetary: 300_000 },
      { id: 'old1', lastPurchase: '2025-02-01', frequency: 1, monetary: 1_000 },
      { id: 'old2', lastPurchase: '2025-03-01', frequency: 2, monetary: 2_000 },
      { id: 'mid', lastPurchase: '2026-03-01', frequency: 5, monetary: 50_000 },
      { id: 'mid2', lastPurchase: '2026-02-01', frequency: 6, monetary: 60_000 },
      { id: 'mid3', lastPurchase: '2026-01-01', frequency: 4, monetary: 40_000 },
      { id: 'mid4', lastPurchase: '2025-12-01', frequency: 7, monetary: 70_000 },
    ];
    const seg = Object.fromEntries(rfmAnalysis(cs, '2026-06-01').map((x) => [x.id, x.segment]));
    expect(seg.new).toBe('new');
    expect(['potential', 'champion', 'loyal']).toContain(seg.pot);
    expect(seg.loy).toBe('loyal');
    expect(seg.risk).toBe('at-risk');
  });
  it('同値は中央順位。全員が同じなら全項目 3 点。顧客が 1 人でも 3 点', () => {
    const same = ['a', 'b', 'c'].map((id) => ({ id, lastPurchase: '2026-05-01', frequency: 2, monetary: 100 }));
    expect(rfmAnalysis(same, '2026-06-01').map((x) => x.score)).toEqual(['333', '333', '333']);
    expect(rfmAnalysis([same[0]!], '2026-06-01')[0]!.score).toBe('333');
    expect(rfmAnalysis([], '2026-06-01')).toEqual([]);
  });
  it('入力の並び順で結果を返す', () => {
    expect(rfmAnalysis([...five].reverse(), '2026-06-01').map((x) => x.id)).toEqual(['E', 'D', 'C', 'B', 'A']);
  });
  it('不正な入力（基準日より後の購入・ID の重複・負の値・日付の形式）は拒否する', () => {
    expect(() => rfmAnalysis(five, '2025-01-01')).toThrow('基準日より後');
    expect(() => rfmAnalysis([five[0]!, five[0]!], '2026-06-01')).toThrow('重複');
    expect(() => rfmAnalysis([{ ...five[0]!, monetary: -1 }], '2026-06-01')).toThrow(RfmError);
    expect(() => rfmAnalysis([{ ...five[0]!, frequency: 1.5 }], '2026-06-01')).toThrow(RfmError);
    expect(() => rfmAnalysis(five, '2026/06/01')).toThrow(RfmError);
    expect(() => rfmAnalysis([{ ...five[0]!, lastPurchase: '2026-02-30' }], '2026-06-01')).toThrow(RfmError);
  });
});
