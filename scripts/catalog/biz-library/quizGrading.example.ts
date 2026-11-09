import { buildAttempt, canAttempt, grade, validateQuestions, type Question } from './quizGrading';

const qs: Question[] = [
  { id: 'q1', kind: 'single', choices: ['ヘルメット', '帽子', '素手'], answer: 'ヘルメット' },
  { id: 'q2', kind: 'multiple', points: 2, choices: ['手袋', '保護眼鏡', 'サンダル', '耳栓'], answer: ['手袋', '保護眼鏡', '耳栓'], partial: true },
  { id: 'q3', kind: 'text', answer: ['KY活動', '危険予知'] },
];
console.log(validateQuestions(qs)); // [] なら定義に問題なし

// 受験 ID から並びを決める(同じ受験なら再読み込みしても同じ順番)。正解は渡さない
const paper = buildAttempt(qs, { seed: 'attempt-7f3a', pick: 3 });
console.log(paper.map((p) => [p.id, p.choices]));

// 採点(出題した設問だけ数える)。80% 以上で合格
console.log(grade(qs, { q1: 'ヘルメット', q2: ['手袋', '耳栓'], q3: 'ｋｙ活動' }, { passPercent: 80, questionIds: paper.map((p) => p.id) }));

// 再受験の判定(3 回まで、前回の提出から 60 分あける)
console.log(canAttempt([{ startedAt: new Date('2026-11-09T01:00:00Z'), submittedAt: new Date('2026-11-09T01:10:00Z'), passed: false }], { now: new Date('2026-11-09T01:30:00Z'), maxAttempts: 3, cooldownMin: 60 }));
