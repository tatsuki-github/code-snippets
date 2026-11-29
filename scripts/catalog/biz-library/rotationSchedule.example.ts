import { applyOverrides, generateRotation, whoIsOn } from './rotationSchedule';

const { shifts, load } = generateRotation({
  people: ['佐藤', '鈴木', '高橋', '田中'],
  start: '2026-06-01', end: '2026-07-26', shiftDays: 7,
  unavailable: { 鈴木: [{ from: '2026-06-08', to: '2026-06-14' }] }, // 鈴木は 2 週目が休暇
});
console.log(shifts, load);
console.log(whoIsOn(shifts, '2026-06-10')); // 2 週目の担当
console.log(applyOverrides(shifts.filter((s): s is typeof s & { person: string } => !!s.person), [{ person: '田中', from: '2026-06-02', to: '2026-06-03' }]).slice(0, 3));
