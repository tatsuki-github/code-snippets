import { initialRuns, markStarted, onFinished, readySteps, runStatus, validateDag, type StepDef } from './workflowDag';

// 解析パイプライン: QC → 整列 → 変異検出 → 注釈 → レポート(整列は失敗しやすいので 2 回まで再試行)
const steps: StepDef[] = [
  { id: 'qc', needs: [] },
  { id: 'align', needs: ['qc'], retries: 2 },
  { id: 'call', needs: ['align'] },
  { id: 'annotate', needs: ['call'] },
  { id: 'report', needs: ['annotate'] },
];
console.log(validateDag(steps)); // [] 定義の誤り(循環・未定義の依存)は保存前に検出する

let runs = initialRuns(steps);
let now = Date.now();
console.log(readySteps(steps, runs, now)); // ['qc']
runs = markStarted(steps, runs, 'qc', now);
runs = onFinished(steps, runs, 'qc', 'succeeded', { nowMs: now }).runs;
runs = markStarted(steps, runs, 'align', now);
const r = onFinished(steps, runs, 'align', 'failed', { nowMs: now }); // 失敗 → 再試行待ち(pending + notBefore)
console.log(r.retried, readySteps(steps, r.runs, now)); // true [] (待ち時間が過ぎるまで動かさない)
console.log(runStatus(steps, r.runs)); // 'running'(全体はまだ進行中)
// 状態(runs)は素の JSON。DB の行に保存し、ワーカーが「動かせる処理」を取りに来る
