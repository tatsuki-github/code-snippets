import { halfKanaToFull, hiraganaToKatakana, isKatakana, normalizeForSearch, toHalfWidthAscii } from './kana';

console.log(halfKanaToFull('ﾔﾏﾀﾞ ﾀﾛｳ')); // ヤマダ タロウ
console.log(toHalfWidthAscii('ＡＢＣ１２３')); // ABC123
console.log(hiraganaToKatakana('やまだ')); // ヤマダ
console.log(normalizeForSearch('ﾔﾏﾀﾞ　たろう') === normalizeForSearch('やまだタロウ')); // true
console.log(isKatakana('ヤマダ タロウ')); // true
