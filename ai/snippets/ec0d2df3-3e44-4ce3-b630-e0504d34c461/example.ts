import { billThisTime, initialState, releaseRetainage } from './progressBilling';

// 契約 1,000 万円・保留金 5%・前払金 200 万円（出来高に応じて精算）
const contract = { contractAmount: 10_000_000, retainageRate: 0.05, advancePayment: 2_000_000 };
const m1 = billThisTime(contract, initialState, 0.3); // 累計 30%
const m2 = billThisTime(contract, m1.state, 0.75); // 累計 75%
console.log(m1.total, m2.total);
console.log(releaseRetainage(m2.state)); // 完成・検収後に、留保した 5% を請求
