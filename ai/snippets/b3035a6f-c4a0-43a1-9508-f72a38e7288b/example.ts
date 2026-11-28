import { formatManOku, parseJaNumber, shortJa, toDaiji, toKanji } from './jaNumber';

console.log(formatManOku(123456789)); // 1億2,345万6,789
console.log(shortJa(123456789)); // 1.23億
console.log(toKanji(1234)); // 千二百三十四
console.log(toDaiji(1234)); // 壱千弐百参拾四（領収書・契約書の金額欄）
console.log(parseJaNumber('3億2千万'), parseJaNumber('1.5万'), parseJaNumber('３，０００円')); // 320000000 15000 3000
