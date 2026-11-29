import { describe, expect, it } from 'vitest';
import { auditBarcodeScans } from './scanAudit';

const scan = (eventId: string, barcode: string) => ({ eventId, barcode });

describe('scanAudit', () => {
  it('予定のバーコードがすべて 1 回ずつ読まれたら complete', () => {
    const r = auditBarcodeScans(['A', 'B', 'C'], [scan('e1', 'A'), scan('e2', 'B'), scan('e3', 'C')]);
    expect(r).toEqual({ complete: true, accepted: ['A', 'B', 'C'], missing: [], duplicate: [], unexpected: [], replayed: 0 });
  });
  it('読まれていないものは missing（未完了）', () => {
    const r = auditBarcodeScans(['A', 'B', 'C'], [scan('e1', 'A'), scan('e2', 'B')]);
    expect(r).toMatchObject({ complete: false, missing: ['C'], accepted: ['A', 'B'] });
  });
  it('予定にないバーコードは unexpected、同じバーコードを別イベントで再び読むと duplicate', () => {
    const r = auditBarcodeScans(['A'], [scan('e1', 'A'), scan('e2', 'A'), scan('e3', 'X')]);
    expect(r.duplicate).toEqual([scan('e2', 'A')]);
    expect(r.unexpected).toEqual([scan('e3', 'X')]);
    expect(r.complete).toBe(false);
  });
  it('同じイベント（再送）は 1 回だけ数え、replayed に数える。重複扱いにはしない', () => {
    const r = auditBarcodeScans(['A', 'B'], [scan('e1', 'A'), scan('e1', 'A'), scan('e2', 'B')]);
    expect(r).toMatchObject({ complete: true, replayed: 1, duplicate: [] });
  });
  it('同じイベント ID で内容が違えば、データが壊れているので例外', () => {
    expect(() => auditBarcodeScans(['A', 'B'], [scan('e1', 'A'), scan('e1', 'B')])).toThrow('e1');
  });
  it('予定が空・予定の重複・空白つきや空のバーコードは拒否する', () => {
    expect(() => auditBarcodeScans([], [])).toThrow(TypeError);
    expect(() => auditBarcodeScans(['A', 'A'], [])).toThrow(TypeError);
    expect(() => auditBarcodeScans([' A'], [])).toThrow(TypeError);
    expect(() => auditBarcodeScans(['A'], [scan('', 'A')])).toThrow(TypeError);
    expect(() => auditBarcodeScans(['A'], [scan('e1', 'A ')])).toThrow(TypeError);
  });
});
