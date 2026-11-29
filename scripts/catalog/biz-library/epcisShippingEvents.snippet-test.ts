import { describe, expect, it } from 'vitest';
import { collectEpcisShipping } from './epcisShippingEvents';

const ev = (over = {}) => ({
  type: 'ObjectEvent', action: 'OBSERVE', bizStep: 'shipping', eventID: 'e1', eventTime: '2026-01-01T09:00:00+09:00',
  readPoint: { id: 'urn:epc:id:sgln:0614141.07346.1234' }, epcList: ['urn:epc:id:sgtin:b', 'urn:epc:id:sgtin:a', 'urn:epc:id:sgtin:a'], ...over,
});

describe('epcisShippingEvents', () => {
  it('出荷イベントを、UTC の時刻・重複を除いた EPC の昇順にそろえて返す', () => {
    expect(collectEpcisShipping([ev()])).toEqual([{ id: 'e1', time: '2026-01-01T00:00:00.000Z', readPoint: 'urn:epc:id:sgln:0614141.07346.1234', epcs: ['urn:epc:id:sgtin:a', 'urn:epc:id:sgtin:b'] }]);
  });
  it('bizStep の 3 つの書き方（短縮・URN・GS1 の URL）を受け付ける', () => {
    for (const bizStep of ['shipping', 'urn:epcglobal:cbv:bizstep:shipping', 'https://ref.gs1.org/cbv/BizStep-shipping'])
      expect(collectEpcisShipping([ev({ bizStep })]), bizStep).toHaveLength(1);
  });
  it('出荷以外（受領・ObjectEvent 以外・OBSERVE 以外）は無視する', () => {
    expect(collectEpcisShipping([ev({ bizStep: 'receiving' }), ev({ type: 'AggregationEvent' }), ev({ action: 'ADD' })])).toEqual([]);
  });
  it('同じ eventID で同じ内容は 1 件にまとめ、内容が食い違えば拒否する', () => {
    expect(collectEpcisShipping([ev(), ev()])).toHaveLength(1);
    expect(collectEpcisShipping([ev(), ev({ eventID: 'e2' })])).toHaveLength(2);
    expect(() => collectEpcisShipping([ev(), ev({ epcList: ['x'] })])).toThrow('Conflicting');
  });
  it('出荷イベントの必須項目の欠け・タイムゾーンの無い時刻は拒否する', () => {
    expect(() => collectEpcisShipping([ev({ eventID: '' })])).toThrow(TypeError);
    expect(() => collectEpcisShipping([ev({ epcList: [] })])).toThrow(TypeError);
    expect(() => collectEpcisShipping([ev({ readPoint: undefined })])).toThrow(TypeError);
    expect(() => collectEpcisShipping([ev({ eventTime: '2026-01-01T09:00:00' })])).toThrow(TypeError);
    expect(() => collectEpcisShipping([ev({ eventTime: 'garbage' })])).toThrow(TypeError);
  });
});
