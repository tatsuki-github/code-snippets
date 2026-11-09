import { planCharge, recommendPlan, tieredCharge, type Plan } from './tieredPricing';

// 通話料: 30 秒ごとに 22 円(61 秒は 90 秒 = 3 単位)
console.log(tieredCharge(61, [{ upTo: null, price: 22 }], { block: 30 }).charge / 22); // 3 単位 → 66 円

const small: Plan = { id: 'small', base: 1000, includedUsage: 3000, tiers: [{ upTo: null, price: 1, per: 2 }], cap: 3000 }; // 3GB 込み、超過は 0.5 円/MB、3000 円で頭打ち
const large: Plan = { id: 'large', base: 2800, includedUsage: 20000, tiers: [{ upTo: null, price: 1 }] };
console.log(planCharge(5000, small).total, planCharge(100000, small).capped); // 2000 true
console.log(recommendPlan([2000, 4000, 9000], [small, large]).map((r) => `${r.id}:${r.total}`));
