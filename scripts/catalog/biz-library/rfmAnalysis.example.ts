import { rfmAnalysis } from './rfmAnalysis';

const rows = rfmAnalysis([
  { id: 'A', lastPurchase: '2026-05-28', frequency: 24, monetary: 480_000 },
  { id: 'B', lastPurchase: '2026-05-10', frequency: 12, monetary: 150_000 },
  { id: 'C', lastPurchase: '2026-03-01', frequency: 6, monetary: 60_000 },
  { id: 'D', lastPurchase: '2025-11-20', frequency: 3, monetary: 30_000 },
  { id: 'E', lastPurchase: '2025-06-01', frequency: 1, monetary: 8_000 },
], '2026-06-01');
console.log(rows.map((x) => `${x.id}:${x.score}:${x.segment}`).join(' ')); // A:555:champion B:444:champion C:333:needs-attention D:222:hibernating E:111:hibernating
