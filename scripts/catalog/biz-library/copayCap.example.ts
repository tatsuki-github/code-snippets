import { CAP_BY_CATEGORY, copayment, manageCap, serviceCost } from './copayCap';

const total = serviceCost(18_200, 10.84); // 地域区分の単価 10.84 円/単位 → 197,288 円
console.log(total, copayment(total, { cap: CAP_BY_CATEGORY.general1 })); // 1 割は 19,728 円だが、一般 1 の上限 9,300 円で止まる
console.log(manageCap([{ office: 'A事業所', copay: 6000 }, { office: 'B事業所', copay: 5000 }], 9300)); // 合計 11,000 円 → A 6,000 円・B 3,300 円（B は 1,700 円減）
console.log(manageCap([{ office: 'A事業所', copay: 6000 }, { office: 'B事業所', copay: 5000 }], 9300, ['B事業所', 'A事業所'])); // 管理事業所を B にして順を変える
