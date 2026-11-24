import { parseJapaneseNumber, toJapaneseUnits, toKanji } from './kanjiNumber';

// 見積書・契約書・アンケートの自由記述から金額や数量を読む
for (const s of ['一万二千円', '１２億３４５６万', '3.5万円', '1,234万5千円', '二〇二六年', '金壱萬弐阡円也', 'マイナス五百', '約3万']) {
  console.log(s, '→', parseJapaneseNumber(s)); // 約3万 は読めないので null（推測しない）
}

console.log(toKanji(2026)); // 二千二十六
console.log(toKanji(2026, { style: 'positional' })); // 二〇二六（縦書きの年）
console.log(toKanji(123000, { daiji: true }) + '円也'); // 壱拾弐萬参千円也（領収書の金額）
console.log(toJapaneseUnits(1_234_567_890)); // 12億3456万7890
