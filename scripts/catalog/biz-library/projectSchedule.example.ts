import { delayImpact, schedule, type Task } from './projectSchedule';

// 土日と 11/23(祝) を休工にした稼働日カレンダー
const closed = new Set(['2026-11-23']);
const isWorkday = (d: string) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !closed.has(d); };

const tasks: Task[] = [
  { id: '基礎', days: 5 },
  { id: '配筋', days: 3, needs: ['基礎'] },
  { id: '型枠', days: 4, needs: ['基礎'] },
  { id: 'コンクリート打設', days: 1, needs: ['配筋', '型枠'] },
  { id: '養生', days: 0, needs: [{ id: 'コンクリート打設', lag: 3 }] }, // 打設の後 3 稼働日あけてマイルストーン
];
const plan = schedule(tasks, { start: '2026-11-09', isWorkday });
console.log(plan.end, plan.criticalPath); // 型枠が長いので 配筋 に余裕 1 日。クリティカルは 基礎→型枠→打設→養生
console.log(plan.tasks.map((t) => `${t.id} ${t.start}〜${t.end} 余裕${t.float}`));
console.log(delayImpact(tasks, { start: '2026-11-09', isWorkday }, '配筋', 2)); // 配筋が 2 日延びると型枠より長くなり、全体が 1 日遅れる
