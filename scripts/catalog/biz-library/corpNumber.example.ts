import { formatCorporateNumber, isValidCorporateNumber, parseCorporateNumber, parseInvoiceNumber } from './corpNumber';

console.log(isValidCorporateNumber('7000012050002')); // true（検査用数字が正しい）
console.log(isValidCorporateNumber('1000012050002')); // false（1 桁違い）
console.log(parseCorporateNumber('７０００-０１２０-５０００２')); // '7000012050002'（全角・ハイフン可）
console.log(formatCorporateNumber('7000012050002')); // 7000-0120-50002

const inv = parseInvoiceNumber('Ｔ7000012050002');
console.log(inv?.value, inv?.corporateCheckOk); // 'T7000012050002' true
// 形式が正しくても実在するとは限らない。取引開始時は国税庁の公表サイトで登録の有無を確認する
