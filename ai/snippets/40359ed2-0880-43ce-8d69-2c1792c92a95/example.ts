import { bollinger, macd, rsi, sma } from './technicalIndicators';

const closes = [100, 102, 101, 105, 107, 106, 110, 112, 111, 115, 117, 116, 120, 118, 121, 123];
console.log(sma(closes, 5).at(-1));
console.log(rsi(closes, 14).at(-1)); // 70 以上は買われすぎの目安
console.log(macd(closes, 3, 6, 3).histogram.at(-1));
console.log(bollinger(closes, 5).upper.at(-1));
