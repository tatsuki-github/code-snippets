import { abcAnalysis } from './abcAnalysis';

const r = abcAnalysis([{ id: 'P1', value: 5000 }, { id: 'P2', value: 3000 }, { id: 'P3', value: 1000 }, { id: 'P4', value: 500 }, { id: 'P5', value: 300 }, { id: 'P6', value: 200 }]);
console.log(r.rows.map((x) => `${x.id}:${x.rank}(${x.cumulativeShare.toFixed(0)}%)`).join(' ')); // P1:A(50%) P2:A(80%) P3:B(90%) P4:B(95%) P5:C(98%) P6:C(100%)
console.log(r.summary);
