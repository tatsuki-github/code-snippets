import { NgWordFilter } from './ngWordFilter';

const f = new NgWordFilter(['ばか', 'spam']);
console.log(f.has('バ・カ！')); // true（カタカナ・区切りの回避も検出）
console.log(f.mask('この ば.か な人')); // 'この ＊＊＊ な人'（元の文字位置でマスク）
console.log(f.has('spamming'), f.has('this is spam!')); // false（語の一部）, true
