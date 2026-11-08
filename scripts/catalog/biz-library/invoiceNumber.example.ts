import { formatCorporateNumber, isValidCorporateNumber, parseCorporateNumber, parseInvoiceNumber } from './invoiceNumber';

console.log(isValidCorporateNumber('7000012050002')); // true（国税庁の法人番号）
console.log(isValidCorporateNumber('7000012050003')); // false（チェックデジット不一致）

const r = parseInvoiceNumber('Ｔ７０００－０１２０－５０００２');
if (r.valid) console.log(r.normalized, r.kind); // T7000012050002 corporation
// 実在確認は国税庁 適格請求書発行事業者公表システム Web-API で行う

console.log(parseCorporateNumber('７０００-０１２０-５０００２')); // '7000012050002'(入力欄の正規化。不正なら null)
console.log(formatCorporateNumber('7000012050002')); // 7000-0120-50002
