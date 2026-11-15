import { convertCurrency, convertUnit, parseQuantity, toMinorUnits } from './unitConvert';

console.log(convertUnit(5, 'km', 'mi')); // 3.106855…
console.log(convertUnit(72, '°F', '°C')); // 22.2222…（温度は目盛りの原点も考慮）
console.log(convertUnit(100, '坪', 'm2'), convertUnit(1, '貫', 'kg')); // 330.578… 3.75（尺貫法）
console.log(convertUnit(1, 'GiB', 'MB')); // 1073.741824
const q = parseQuantity('55 mph');
console.log(convertUnit(q.value, q.unit, 'km/h')); // 88.51392

// 通貨: 10 進で正確に計算し、換算先の小数桁（JPY は 0・KWD は 3）で 1 回だけ丸める。レートは文字列で渡す
const rates = { base: 'USD', rates: { JPY: '150.25', EUR: '0.92', KWD: '0.307' } };
console.log(convertCurrency('100', 'USD', 'JPY', rates)); // "15025"
console.log(convertCurrency('1000', 'JPY', 'EUR', rates)); // "6.12"（JPY → USD → EUR）
console.log(convertCurrency('0.005', 'USD', 'USD', rates, { rounding: 'half-even' })); // "0.00"（銀行丸め）
console.log(toMinorUnits('19.99', 'USD')); // 1999n（最小単位の整数で持てば、足し算に誤差が出ない）
