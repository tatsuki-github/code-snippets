import { evaluate, formatConfusion, mcnemar } from './classifierMetrics';

// 人が付けた正解と、LLM の分類結果（プロンプト A・B）
const gold = ['請求', '請求', 'アカウント', '解約', '請求', 'アカウント', '解約', '請求', 'アカウント', '請求'];
const promptA = ['請求。', '請求', 'アカウント', '請求', '請求', '不明', '解約', '請求', 'アカウント', 'アカウント'];
const promptB = ['請求', '請求', 'アカウント', '解約', '請求', 'アカウント', '解約', '請求', '請求', '請求'];

const m = evaluate(gold, promptA, { abstain: ['不明'] });
console.log(m.accuracy, m.coverage, m.accuracyWhenAnswered, m.macro.f1, m.kappa);
console.log(formatConfusion(m.labels, m.matrix));
console.log(m.perLabel); // ラベルごとの適合率・再現率・F1

// B のほうが良さそうだが、差は偶然の範囲か？
console.log(mcnemar(gold, promptA, promptB)); // { onlyA, onlyB, pValue, significant }（10 件では判断できないことが多い）
