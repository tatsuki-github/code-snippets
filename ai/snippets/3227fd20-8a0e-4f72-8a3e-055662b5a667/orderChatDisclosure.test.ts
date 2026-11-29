import { describe, expect, it } from 'vitest';
import { discloseOrderChatStatus } from './orderChatDisclosure';

const order = { id: 'ORD-1', tenant: 't1', owner: 'u1', status: 'shipped', deliveryDate: '2026-04-05' };
const scope = { tenant: 't1', owner: 'u1', requestedId: 'ORD-1', verified: true };

describe('discloseOrderChatStatus（チャットで注文状況を答えてよいか）', () => {
  it('本人確認済みで、テナント・所有者・注文番号がすべて一致したときだけ、状況を返す', () => {
    expect(discloseOrderChatStatus(order, scope)).toEqual({ kind: 'order', id: 'ORD-1', status: 'shipped', deliveryDate: '2026-04-05' });
  });
  it('配達予定日がなければ null。注文のその他の項目（住所など）は返さない', () => {
    const r = discloseOrderChatStatus({ ...order, deliveryDate: undefined, address: '東京都…' } as never, scope);
    expect(r).toEqual({ kind: 'order', id: 'ORD-1', status: 'shipped', deliveryDate: null });
  });
  it('本人確認が済んでいない・注文がない・他人の注文・他のテナント・別の注文番号は、同じ「見つからない」を返す（存在の有無を漏らさない）', () => {
    const unavailable = { kind: 'unavailable' };
    expect(discloseOrderChatStatus(order, { ...scope, verified: false })).toEqual(unavailable);
    expect(discloseOrderChatStatus(null, scope)).toEqual(unavailable);
    expect(discloseOrderChatStatus(order, { ...scope, owner: 'u2' })).toEqual(unavailable);
    expect(discloseOrderChatStatus(order, { ...scope, tenant: 't2' })).toEqual(unavailable);
    expect(discloseOrderChatStatus(order, { ...scope, requestedId: 'ORD-2' })).toEqual(unavailable);
  });
  it('verified が true でない値（"true"・1）は確認済みとみなさない', () => {
    expect(discloseOrderChatStatus(order, { ...scope, verified: 'true' as never })).toEqual({ kind: 'unavailable' });
    expect(discloseOrderChatStatus(order, { ...scope, verified: 1 as never })).toEqual({ kind: 'unavailable' });
  });
  it('4 つの状態（processing・shipped・delivered・cancelled）は通し、未知の状態・不正な日付は TypeError', () => {
    for (const status of ['processing', 'shipped', 'delivered', 'cancelled']) expect(discloseOrderChatStatus({ ...order, status }, scope)).toMatchObject({ kind: 'order', status });
    expect(() => discloseOrderChatStatus({ ...order, status: 'lost' }, scope)).toThrow(TypeError);
    expect(() => discloseOrderChatStatus({ ...order, deliveryDate: '2026/04/05' }, scope)).toThrow(TypeError);
  });
  it('照会の条件が不正（テナント・所有者が空・注文番号の形式違反）なら TypeError', () => {
    expect(() => discloseOrderChatStatus(order, { ...scope, tenant: '' })).toThrow(TypeError);
    expect(() => discloseOrderChatStatus(order, { ...scope, owner: '' })).toThrow(TypeError);
    for (const requestedId of ['', 'a b', "x'--", 'a'.repeat(65), '../x']) expect(() => discloseOrderChatStatus(order, { ...scope, requestedId }), requestedId).toThrow(TypeError);
  });
});
