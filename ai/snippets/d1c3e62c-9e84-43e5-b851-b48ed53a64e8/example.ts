import { optimizeRoute } from './routeOptimizer';

// 倉庫（東京駅付近）から、配送先を回って倉庫へ戻る順番
const stops = [
  { id: '倉庫', x: 139.7671, y: 35.6812 },
  { id: '渋谷', x: 139.7016, y: 35.658 },
  { id: '上野', x: 139.7774, y: 35.7141 },
  { id: '新宿', x: 139.7005, y: 35.6896 },
  { id: '品川', x: 139.7387, y: 35.6285 },
];
const r = optimizeRoute(stops, { metric: 'haversine', startId: '倉庫', closed: true });
console.log(r.order.map((p) => p.id).join(' → '), Math.round(r.length), 'm');
