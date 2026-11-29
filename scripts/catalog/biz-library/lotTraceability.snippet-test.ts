import { describe, expect, it } from 'vitest';
import { LotGraph } from './lotTraceability';

function build() {
  const g = new LotGraph();
  g.addProduction({ output: 'DOUGH-1', inputs: [{ lot: 'FLOUR-A' }, { lot: 'EGG-1' }] });
  g.addProduction({ output: 'DOUGH-2', inputs: [{ lot: 'FLOUR-B' }, { lot: 'EGG-1' }] });
  g.addProduction({ output: 'CAKE-1', inputs: [{ lot: 'DOUGH-1' }, { lot: 'SUGAR' }] });
  g.addProduction({ output: 'CAKE-2', inputs: [{ lot: 'DOUGH-2' }, { lot: 'SUGAR' }] });
  g.addShipment({ lot: 'CAKE-1', customer: 'A 店' });
  g.addShipment({ lot: 'CAKE-2', customer: 'B 店' });
  g.addShipment({ lot: 'CAKE-2', customer: 'C 店' });
  return g;
}

describe('lotTraceability', () => {
  it('前向き: 小麦粉 A を使った製品と出荷先は DOUGH-1 → CAKE-1 → A 店だけ', () => {
    const f = build().forward('FLOUR-A');
    expect(f.lots).toEqual(['CAKE-1', 'DOUGH-1']);
    expect(f.shipments.map((s) => s.customer)).toEqual(['A 店']);
  });
  it('前向き: 卵 1 は両方の生地を通じて全製品・全出荷先に広がる。砂糖も同様', () => {
    const f = build().forward('EGG-1');
    expect(f.lots).toEqual(['CAKE-1', 'CAKE-2', 'DOUGH-1', 'DOUGH-2']);
    expect(f.shipments.map((s) => s.customer).sort()).toEqual(['A 店', 'B 店', 'C 店']);
    expect(build().forward('SUGAR').lots).toEqual(['CAKE-1', 'CAKE-2']);
  });
  it('後ろ向き: CAKE-2 の材料は DOUGH-2・砂糖・小麦粉 B・卵 1。原材料（さらに元がないもの）だけも返す', () => {
    const b = build().backward('CAKE-2');
    expect(b.lots).toEqual(['DOUGH-2', 'EGG-1', 'FLOUR-B', 'SUGAR']);
    expect(b.rawLots).toEqual(['EGG-1', 'FLOUR-B', 'SUGAR']);
  });
  it('回収の範囲: 疑わしいロットが複数でも重複なし', () => {
    const r = build().recallScope(['FLOUR-A', 'FLOUR-B']);
    expect(r.lots).toEqual(['CAKE-1', 'CAKE-2', 'DOUGH-1', 'DOUGH-2', 'FLOUR-A', 'FLOUR-B']);
    expect(r.customers).toEqual(['A 店', 'B 店', 'C 店']);
  });
  it('未知のロットは空。出荷先のあるロット自体の出荷も含む', () => {
    const g = build();
    expect(g.forward('NOPE')).toEqual({ lots: [], shipments: [] });
    expect(g.forward('CAKE-2').shipments).toHaveLength(2);
    expect(g.backward('FLOUR-A')).toEqual({ lots: [], rawLots: [] });
  });
  it('循環を含んでも止まらず、自分自身を結果に含めない', () => {
    const g = new LotGraph();
    g.addProduction({ output: 'B', inputs: [{ lot: 'A' }] });
    g.addProduction({ output: 'A', inputs: [{ lot: 'B' }] }); // 再加工などで循環
    expect(g.forward('A').lots).toEqual(['B']);
    expect(g.backward('A').lots).toEqual(['B']);
  });
  it('不正な記録は例外', () => {
    const g = new LotGraph();
    expect(() => g.addProduction({ output: '', inputs: [{ lot: 'x' }] })).toThrow();
    expect(() => g.addProduction({ output: 'x', inputs: [] })).toThrow();
    expect(() => g.addShipment({ lot: 'x', customer: '' })).toThrow();
  });
});
