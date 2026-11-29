import { evaluateBids } from './bidEvaluation';

// 価格 30 点 + 技術 70 点の総合評価。予定価格 1,200 万円、最低制限価格 800 万円
const r = evaluateBids(
  [{ id: 'A社', price: 10_000_000, technicalScore: 60 }, { id: 'B社', price: 9_000_000, technicalScore: 50 }, { id: 'C社', price: 7_000_000, technicalScore: 70 }, { id: 'D社', price: 13_000_000, technicalScore: 65 }],
  { priceMax: 30, technicalMax: 70, ceilingPrice: 12_000_000, floorPrice: 8_000_000 },
);
console.log(r.ranking.map((x) => `${x.rank}位 ${x.id} 価格点${x.priceScore} 総合${x.total}`)); // ['1位 A社 価格点27 総合87', '2位 B社 価格点30 総合80']
console.log(r.disqualified); // C社（最低制限価格未満）、D社（予定価格超え）
