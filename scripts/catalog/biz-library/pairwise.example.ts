import { pairwise, uncoveredPairs } from './pairwise';

const params = {
  browser: ['Chrome', 'Safari', 'Edge', 'Firefox'],
  os: ['Windows', 'macOS', 'iOS', 'Android'],
  member: ['ゲスト', '一般', 'プレミアム'],
  payment: ['カード', 'コンビニ', '後払い'],
  coupon: [true, false],
} as const;

const { cases, infeasible, exhaustive } = pairwise(params, {
  // Safari は Apple の OS だけ、Edge は iOS / Android 以外。後払いは会員のみ
  constraint: (c) =>
    !(c.browser === 'Safari' && c.os !== undefined && !['macOS', 'iOS'].includes(c.os)) &&
    !(c.browser === 'Edge' && (c.os === 'iOS' || c.os === 'Android')) &&
    !(c.payment === '後払い' && c.member === 'ゲスト'),
  seeds: [
    {
      browser: 'Chrome',
      os: 'Windows',
      member: 'プレミアム',
      payment: 'カード',
      coupon: true,
    },
  ], // 主要な経路は必ず入れる
});
console.log(`${exhaustive} 通り → ${cases.length} ケース`); // 288 通り → 17 ケース（下限は 4 × 4 = 16）
console.table(cases);
console.log('制約で作れない組', infeasible.length);

// 手で作った項目書の抜けを調べる
console.log(uncoveredPairs(params, [{ browser: 'Chrome', os: 'Windows' }]).length);
