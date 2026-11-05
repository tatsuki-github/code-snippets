import { decodeCsvBytes, encodeShiftJis, parseCsvObjects, stringifyCsv } from './csv';

const text = '﻿名前,メモ\r\n"山田, 太郎","1行目\n2行目"\r\n';
console.log(parseCsvObjects(text)); // [{ 名前: '山田, 太郎', メモ: '1行目\n2行目' }]

const out = stringifyCsv([['名前', '金額'], ['=cmd|calc', 1200]]); // Excel 用 BOM つき、数式は無害化
console.log(out);

// 給与ソフトが Shift_JIS の CSV を要求する場合（BOM は付けない）
const sjis = encodeShiftJis(stringifyCsv([['社員番号', '氏名'], ['001', '髙橋 太郎']], { bom: false }), { onUnmappable: 'replace' });
console.log(sjis.length);

// ユーザーがアップロードした CSV は文字コードが不明（Excel 保存の Shift_JIS が多い）。バイト列から判定して読む
const { text: decoded, encoding } = decodeCsvBytes(sjis);
console.log(encoding, parseCsvObjects(decoded));
