import { compareJa, indexHeading, sortJa } from './jaSort';

console.log(['file10.txt', 'file2.txt', 'file1.txt'].sort(compareJa)); // file1, file2, file10
console.log(['ガ', 'あ', 'カ', 'さ', 'ｱ'].sort(compareJa)); // ひらがな・カタカナ・半角を同列に五十音で

// 漢字の氏名は読みを持たせて並べる
const people = [{ name: '佐藤', kana: 'さとう' }, { name: '青木', kana: 'あおき' }, { name: '鈴木', kana: 'すずき' }];
console.log(sortJa(people, { text: (p) => p.name, reading: (p) => p.kana }).map((p) => p.name)); // 青木, 佐藤, 鈴木
console.log(indexHeading('さとう'), indexHeading('Apple')); // さ行 A
