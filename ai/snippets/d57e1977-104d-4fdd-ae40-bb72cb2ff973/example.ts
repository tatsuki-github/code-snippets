import { rentalBrokerFee, saleBrokerFee } from './brokerFee';

console.log(saleBrokerFee(30_000_000)); // { excludingTax: 960000, includingTax: 1056000 }  (3% + 6 万円)
console.log(saleBrokerFee(5_000_000, { lowCostHome: true })); // { excludingTax: 300000, includingTax: 330000 }  (800 万円以下の空き家等は 30 万円まで)
console.log(rentalBrokerFee(100_000)); // 居住用: 借主・貸主それぞれ 0.5 か月分（税込 55,000 円）まで
