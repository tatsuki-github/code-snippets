import { readFileSync } from 'node:fs';
import { readXlsx, sheetToObjects } from './xlsxRead';

const sheets = readXlsx(readFileSync('利用者一覧.xlsx'));
const rows = sheetToObjects(sheets[0]!); // 1 行目が見出し
console.log(sheets.map((s) => s.name), rows[0]); // 日付セルは 'YYYY-MM-DD'、数値セルは number（先頭 0 の番号は文字列セルにしておく運用が安全）
