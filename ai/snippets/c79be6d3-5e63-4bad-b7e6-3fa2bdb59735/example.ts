import { canWork, expiryAlerts, remainingToCap, renewalWindow } from './residencePeriod';

console.log(renewalWindow('2026-04-01', '2027-03-31')); // 申請は 2026-12-31 から 2027-03-31 まで
console.log(canWork('2026-12-31', '2027-01-15', { appliedOn: '2026-12-20' })); // 申請中なので特例期間として就労可
console.log(canWork('2026-12-31', '2027-01-15')); // 申請なし → 不可
console.log(remainingToCap([{ from: '2022-04-01', to: '2024-03-31' }, { from: '2024-04-01', to: '2025-03-31' }], 60)); // 通算 3 年 → 残り 2 年
console.log(expiryAlerts([{ id: 'A', periodStart: '2026-04-01', validUntil: '2027-03-31' }], '2027-01-10'));
