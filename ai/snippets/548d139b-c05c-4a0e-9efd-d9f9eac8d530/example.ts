import { analyzeRegex, compileUserRegex, escapeRegExp, testLimited, UnsafeRegexError } from './regexSafety';

// 1. 自分たちのコードの正規表現を点検（CI で既存の入力検証の正規表現を一覧にして通すとよい）
console.log(analyzeRegex(/^([a-zA-Z0-9]+\.?)+@example\.com$/));
// [{ level: 'high', kind: 'nested-quantifier', message: '繰り返しの中に繰り返しがある…' }]

// 2. 管理画面で「入力チェックの正規表現」を登録させる
export function saveValidationRule(pattern: string) {
  try {
    compileUserRegex(pattern, { maxLength: 100 });
  } catch (e) {
    if (e instanceof UnsafeRegexError) return { ok: false, error: '処理が遅くなるおそれのあるパターンです。繰り返しの入れ子を避けてください' };
    return { ok: false, error: '正規表現として正しくありません' };
  }
  return { ok: true };
}

// 3. 利用者の検索語は記号をエスケープしてから
const q = 'C++ (入門)';
const re = new RegExp(escapeRegExp(q), 'i');
console.log(testLimited(re, '書籍: C++ (入門) 第 3 版', 5_000)); // true
