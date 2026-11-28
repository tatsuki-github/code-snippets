import { Waitlist, cancellationFee } from './cancellationPolicy';

const tiers = [{ fromDaysBefore: 7, rate: 0 }, { fromDaysBefore: 3, rate: 0.3 }, { fromDaysBefore: 1, rate: 0.5 }, { fromDaysBefore: 0, rate: 1 }];
console.log(cancellationFee(20000, '2026-05-10', '2026-05-06', tiers)); // 4 日前: 30% → 手数料 6,000、返金 14,000

const w = new Waitlist(2, 24 * 3600_000); // 定員 2、繰り上げ後 24 時間で承諾
w.join('a'); w.join('b'); w.join('c'); // c はキャンセル待ち 1 番
console.log(w.cancel('a', 0)); // c が繰り上げ（承諾待ち）
