import { formatRecord, parseRecord, type Layout } from './fixedWidth';

// 基幹システムへ渡す社員マスタ（1 行 40 バイト・Shift_JIS）
const employee: Layout = [
  { name: 'kind', width: 1, value: '1' },
  { name: 'code', width: 6, type: 'number' },
  { name: 'name', width: 20, truncate: true }, // 全角 10 文字まで
  { name: 'dept', width: 4 },
  { name: 'salary', width: 9, type: 'number' },
];

const line = formatRecord({ code: 123, name: '山田　太郎', dept: 'S01', salary: 350000 }, employee);
console.log(JSON.stringify(line)); // "1000123山田　太郎          S01 000350000"
console.log(parseRecord(line, employee)); // { kind: '1', code: 123, name: '山田　太郎', dept: 'S01', salary: 350000 }

// ファイルに書くときは Shift_JIS に変換する（全角を含む場合は TextDecoder の逆が無いので iconv-lite 等を使う）
