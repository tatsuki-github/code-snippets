import { VelocityChecker } from './velocityRules';

const v = new VelocityChecker([
  { name: 'card-10min', by: 'card', windowMs: 600_000, maxCount: 3, action: 'review' },
  { name: 'ip-cards', by: 'ip', windowMs: 3_600_000, maxDistinct: { field: 'card', max: 5 }, action: 'block' },
  { name: 'user-day-amount', by: 'user', windowMs: 86_400_000, maxAmount: 300_000, action: 'review' },
]);
console.log(v.check({ ts: Date.now(), keys: { card: 'c1', ip: '203.0.113.5', user: 'u1' }, attrs: { card: 'c1' }, amount: 12000 }));
