import { ageBand, anonymize, assess, suppress, topCategories, zipPrefix, type Row } from './kAnonymity';

// 委託先へ渡す前の受診データ（架空）。氏名・ID はすでに削除済み
const rows: Row[] = Array.from({ length: 300 }, (_, i) => ({
  age: 20 + ((i * 37) % 60),
  sex: i % 2 ? '男' : '女',
  zip: `${100 + (i % 7)}${String(1000 + ((i * 13) % 9000)).padStart(4, '0')}`,
  job: ['会社員', '自営業', '公務員', '学生', '医師'][i % 5]!,
  disease: ['高血圧', '糖尿病', '喘息', '腰痛'][(i * 7) % 4]!,
}));

const qi = ['age', 'sex', 'zip', 'job'];
console.log(assess(rows, qi, { k: 5 }).k); // 1（このままでは 1 人に絞れる行がある）

const result = anonymize(
  rows,
  [
    { column: 'age', levels: [ageBand(5), ageBand(10), ageBand(20), suppress()] },
    { column: 'zip', levels: [zipPrefix(3), zipPrefix(1), suppress()] },
    { column: 'job', levels: [topCategories(['会社員', '自営業']), suppress()] },
    { column: 'sex', levels: [suppress()] },
  ],
  { k: 5, l: 2, sensitive: 'disease', maxSuppression: 0.02 },
);
console.log(result?.levels, result?.suppressedRows, result?.assessment.k, result?.assessment.l);
// どの列をどこまで粗くすれば k=5・l=2 を満たすか（満たせなければ null）
