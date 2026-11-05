import { add, allocate, formatMoney, money, multiply, parseMoney } from './money';

const price = parseMoney('1,980', 'JPY');
const total = add(multiply(price, 3), money(500, 'JPY'));
console.log(formatMoney(total)); // ￥6,440

console.log(allocate(money(10_000, 'JPY'), [1, 1, 1]).map((m) => m.amount)); // [3334, 3333, 3333]
console.log(parseMoney('19.99', 'USD').amount); // 1999（0.1+0.2 のような誤差なし）
