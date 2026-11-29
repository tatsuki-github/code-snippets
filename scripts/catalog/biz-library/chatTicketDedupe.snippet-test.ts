import { describe, expect, it } from 'vitest';
import { planUniqueChatTickets } from './chatTicketDedupe';

const t = (turn: string, category: 'billing' | 'delivery' | 'technical' = 'billing', tenant = 'acme', thread = 'th1') => ({ tenant, thread, turn, category });

describe('chatTicketDedupe', () => {
  it('同じ（テナント・スレッド・ターン・分類）は 1 件にまとめる', () => {
    const r = planUniqueChatTickets([t('1'), t('1'), t('2')], new Set());
    expect(r.map((x) => x.turn)).toEqual(['1', '2']);
  });
  it('分類・テナントが違えば別のチケット', () => {
    expect(planUniqueChatTickets([t('1', 'billing'), t('1', 'delivery'), t('1', 'billing', 'beta')], new Set())).toHaveLength(3);
  });
  it('既存のチケットは作り直さない', () => {
    const first = planUniqueChatTickets([t('1')], new Set());
    expect(planUniqueChatTickets([t('1'), t('2')], new Set([first[0]!.key])).map((x) => x.turn)).toEqual(['2']);
  });
  it('区切り文字を含む ID は拒否し、キーの衝突を起こさない', () => {
    expect(() => planUniqueChatTickets([t('1', 'billing', 'a b')], new Set())).toThrow(TypeError);
    expect(() => planUniqueChatTickets([t('1', 'refund' as never)], new Set())).toThrow(TypeError);
    expect(() => planUniqueChatTickets([t('x'.repeat(81))], new Set())).toThrow(TypeError);
  });
});
