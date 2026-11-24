import { writeFileSync } from 'node:fs';
import { buildZenginFile, parseZenginFile, toZenginKana } from './zenginTransfer';

console.log(toZenginKana('ヤマダ　タロウ')); // ﾔﾏﾀﾞ ﾀﾛｳ
console.log(toZenginKana('ｶ)ﾃｽﾄショウジ')); // ｶ)ﾃｽﾄｼﾖｳｼﾞ（小さいカナは大きいカナに）
// 「株式会社」などの漢字は使えないので、略語（ｶ) / (ｶ など）にしてから渡す

// 月末の支払いを総合振込のファイルにする
const file = buildZenginFile(
  { requesterCode: '1234567890', requesterName: 'ｶ)ｻﾝﾌﾟﾙ', transferDate: '1125', bankCode: '0001', bankName: 'ﾐｽﾞﾎ', branchCode: '001', branchName: 'ﾄｳｷﾖｳｴｲｷﾞﾖｳﾌﾞ', accountType: 1, accountNumber: '1234567' },
  [
    { bankCode: '0005', bankName: 'ﾐﾂﾋﾞｼﾕｰｴﾌｼﾞｴｲ', branchCode: '001', branchName: 'ﾎﾝﾃﾝ', accountType: 1, accountNumber: '7654321', payeeName: 'ゆうげんがいしゃ　ヤマダ', amount: 108_000, customerCode1: 'INV-0042' },
    { bankCode: '0009', bankName: 'ﾐﾂｲｽﾐﾄﾓ', branchCode: '220', branchName: 'ｼﾌﾞﾔ', accountType: 2, accountNumber: '0001111', payeeName: 'スズキ　ハナコ', amount: 55_000 },
  ],
);
console.log(file.count, file.total); // 2 163000
writeFileSync('sogo-furikomi.txt', file.bytes); // Shift_JIS（1 バイト文字）のまま銀行の画面からアップロードする

// 戻ってきたファイルや作ったファイルの検証
console.log(parseZenginFile(file.text).problems); // []
