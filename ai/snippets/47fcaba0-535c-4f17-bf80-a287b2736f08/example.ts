import { readFileSync } from 'node:fs';
import { ascii, createRowIssues, dateCell, digitsCell, pick, readTable, text, yenCell } from './tableImport';

const rows = readTable(new Uint8Array(readFileSync('利用者一覧.xlsx'))); // CSV（Shift_JIS 等）でも同じ
const issues = createRowIssues();
const valid: { cert: string; name: string; birth: string }[] = [];
rows.forEach((r, i) => {
  const row = i + 2; // 1 行目は見出し
  const cert = digitsCell(pick(r, ['受給者証番号', '受給者証', 'cert_no']), 10); // 見出しの別名を並べる
  const birth = dateCell(pick(r, ['生年月日', '誕生日']));
  if (cert.padded) issues.warn(row, `先頭の0を補いました（${cert.value}）`);
  if (!/^\d{10}$/.test(cert.value)) return issues.error(row, '受給者証番号は10桁にしてください');
  if (!birth) return issues.error(row, '生年月日を読み取れません');
  valid.push({ cert: cert.value, name: text(pick(r, ['氏名', '名前'])), birth });
});
// エラーが 1 行でもあれば登録しない（all-or-nothing）。?dryRun=1 のときは検証結果だけ返す
if (issues.hasErrors) console.log(issues.errors(), ascii('１２３'));
else console.log(`${valid.length} 件を登録`, issues.warnings());

// 金額の列: "¥12,800" "12800円" "△500"(負数) などを円の整数に。読めない値は undefined(行エラーにする)
console.log(yenCell('¥12,800'), yenCell('△500'), yenCell(''), yenCell('12,800.5'));
