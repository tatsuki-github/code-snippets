import { bestMatches, groupSimilar, jaroWinkler, levenshtein, normalizeForMatch, similarity } from './fuzzyMatch';

console.log(levenshtein('kitten', 'sitting')); // 3
console.log(jaroWinkler('MARTHA', 'MARHTA')); // 0.9611…
console.log(normalizeForMatch('㈱ＡＢＣ　ソフト')); // "(株)abc そふと" の記号・空白を除いた形（NFKC・カタカナ→ひらがな）

const customers = ['株式会社 山田商事', '山田商事（株）', 'ヤマダ商事 株式会社', '鈴木工業', '鈴木工業有限会社', '田中製作所'];
const opts = { stripWords: ['株式会社', '有限会社', '(株)', '（株）'] }; // 法人格を除いて比べる
console.log(bestMatches('やまだ商事', customers, { ...opts, threshold: 0.6 })); // 近い順
console.log(groupSimilar(customers, { ...opts, threshold: 0.8 })); // 名寄せ（重複候補のグループ）
console.log(similarity('サーバー', 'サーバ'));
