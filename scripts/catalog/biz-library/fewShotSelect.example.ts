import { formatExamples, selectExamples, type Example } from './fewShotSelect';

// 問い合わせの分類。過去に人が付けたラベルを例として使う
const pool: Example[] = [
  { id: 'e1', input: '請求書の宛名を変更したい', output: '請求', label: '請求' },
  { id: 'e2', input: '請求書が届かない', output: '請求', label: '請求' },
  { id: 'e3', input: '請求書を再発行してほしい', output: '請求', label: '請求' },
  { id: 'e4', input: 'パスワードを忘れた', output: 'アカウント', label: 'アカウント' },
  { id: 'e5', input: 'ログインできない', output: 'アカウント', label: 'アカウント' },
  { id: 'e6', input: '解約の手続きを教えて', output: '解約', label: '解約' },
  { id: 'e7', input: '出力形式の注意', output: '（ラベル名だけを答える）', pinned: true },
];

const { selected, tokens } = selectExamples('請求書の送付先を変えたいのですが', pool, { k: 4, maxPerLabel: 2, tokenBudget: 400 });
console.log(selected.map((e) => e.id), tokens); // ['e1', 'e7', ...]（似た例は 2 件まで・ほかのラベルも入る）
console.log(formatExamples(selected)); // <example index="1">…</example> をシステムプロンプトへ
