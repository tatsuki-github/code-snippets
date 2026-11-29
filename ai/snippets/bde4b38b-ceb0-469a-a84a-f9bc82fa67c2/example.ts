import { LotGraph } from './lotTraceability';

const g = new LotGraph();
g.addProduction({ output: 'DOUGH-0401', inputs: [{ lot: 'FLOUR-A12' }, { lot: 'EGG-0330' }] });
g.addProduction({ output: 'CAKE-0402', inputs: [{ lot: 'DOUGH-0401' }, { lot: 'SUGAR-77' }] });
g.addShipment({ lot: 'CAKE-0402', customer: '○○百貨店' });

console.log(g.forward('FLOUR-A12')); // 小麦粉 A12 を使った製品と出荷先（回収の範囲）
console.log(g.backward('CAKE-0402').rawLots); // この製品の原材料ロット
