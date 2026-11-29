import { describe, expect, it } from 'vitest';
import { inspectX12PurchaseOrders } from './x12OrderEnvelope';

const pad = (s: string, n: number) => s.padEnd(n);
const isa = (control = '000000001') => ['ISA', '00', pad('', 10), '00', pad('', 10), 'ZZ', pad('SENDER', 15), 'ZZ', pad('RECEIVER', 15), '260101', '1200', 'U', '00401', control, '0', 'P', '>'].join('*') + '~';
const po = (control: string, order: string, count = 3) => `ST*850*${control}~BEG*00*SA*${order}**20260101~SE*${count}*${control}~`;
const build = (o: { txs?: string; ge?: string; iea?: string; isaControl?: string } = {}) =>
  isa(o.isaControl) + 'GS*PO*SENDER*RECEIVER*20260101*1200*7*X*004010~' + (o.txs ?? po('0001', 'PO-123')) + (o.ge ?? 'GE*1*7~') + (o.iea ?? 'IEA*1*000000001~');

describe('x12OrderEnvelope', () => {
  it('ISA は固定 106 文字。注文書（850）の制御番号と発注番号を読む', () => {
    expect(isa()).toHaveLength(106);
    expect(inspectX12PurchaseOrders(build())).toEqual({ interchange: '000000001', group: '7', orders: [{ control: '0001', order: 'PO-123' }] });
  });
  it('複数の取引を読み、セグメントの間の改行も許す', () => {
    const txs = po('0001', 'PO-1') + '\n' + po('0002', 'PO-2');
    const r = inspectX12PurchaseOrders(build({ txs, ge: 'GE*2*7~' }));
    expect(r.orders.map((o) => o.order)).toEqual(['PO-1', 'PO-2']);
  });
  it('SE のセグメント数が実際と違えば拒否する', () => {
    expect(() => inspectX12PurchaseOrders(build({ txs: po('0001', 'PO-1', 4) }))).toThrow('Invalid X12 SE');
  });
  it('取引数・グループ・インターチェンジの制御番号の不一致は拒否する', () => {
    expect(() => inspectX12PurchaseOrders(build({ ge: 'GE*2*7~' }))).toThrow(SyntaxError);
    expect(() => inspectX12PurchaseOrders(build({ ge: 'GE*1*8~' }))).toThrow(SyntaxError);
    expect(() => inspectX12PurchaseOrders(build({ iea: 'IEA*1*000000002~' }))).toThrow(SyntaxError);
  });
  it('取引の制御番号の重複・発注番号（BEG）の欠落や重複は拒否する', () => {
    expect(() => inspectX12PurchaseOrders(build({ txs: po('0001', 'A') + po('0001', 'B'), ge: 'GE*2*7~' }))).toThrow('Invalid X12 ST');
    expect(() => inspectX12PurchaseOrders(build({ txs: 'ST*850*0001~SE*2*0001~' }))).toThrow('Invalid X12 SE');
    expect(() => inspectX12PurchaseOrders(build({ txs: 'ST*850*0001~BEG*00*SA*A~BEG*00*SA*B~SE*4*0001~' }))).toThrow('Invalid X12 BEG');
  });
  it('入れ子の封筒セグメント・850 以外の取引・ISA の形式違い・終端の欠落は拒否する', () => {
    expect(() => inspectX12PurchaseOrders(build({ txs: 'ST*850*0001~GS*PO~SE*3*0001~' }))).toThrow('Unexpected X12 envelope');
    expect(() => inspectX12PurchaseOrders(build({ txs: po('0001', 'A').replace('850', '810') }))).toThrow('Invalid X12 ST');
    expect(() => inspectX12PurchaseOrders('ISA*short')).toThrow('Missing fixed-width');
    expect(() => inspectX12PurchaseOrders(build().slice(0, -1))).toThrow(SyntaxError);
    expect(() => inspectX12PurchaseOrders(build({ isaControl: '12345' }))).toThrow(SyntaxError);
  });
});
