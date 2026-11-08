import { addBusinessMinutes, businessMinutesBetween, dueWithPauses } from './slaClock';

const cal = { open: '09:30', close: '18:00', lunch: { from: '12:00', to: '13:00' } }; // JST。祝日・土日は jpHolidays で休業
const jst = (s: string) => new Date(`${s}+09:00`);

// 金曜 17:00 に受付、初回応答は 4 営業時間以内 → 月曜 11:30 まで(土日は進まない)
console.log(addBusinessMinutes(jst('2026-11-06T17:00:00'), 240, cal).toISOString());
// 営業時間外(土曜)の受付は、次の始業(月曜 9:30)から数える
console.log(addBusinessMinutes(jst('2026-11-07T10:00:00'), 60, cal).toISOString());
// 経過した営業時間(分)。お客様の返信待ちの間は止める
const pauses = [{ from: jst('2026-11-09T11:00:00'), to: jst('2026-11-09T15:00:00') }];
console.log(businessMinutesBetween(jst('2026-11-09T09:30:00'), jst('2026-11-09T18:00:00'), cal, pauses));
console.log(dueWithPauses(jst('2026-11-09T10:00:00'), 240, cal, pauses)?.toISOString()); // 停止の分だけ後ろへ
