import type { DatabaseSync } from 'node:sqlite';
import { fromJst } from './lib/bookingSlots';
import { addDays, applyWeeklyLimit, buildShifts, calcShift, closingPeriod, summarizePeriod, weekStartOf, type DayResult, type HoursRule, type PeriodSummary, type Punch } from './lib/workHours';

export type ClientRow = { id: number; code: string; name: string; closing_day: number; round_unit_min: number; break_minutes: number; break_after_min: number; legal_holiday_weekday: number };
export const ruleOf = (c: ClientRow): HoursRule => ({ roundUnitMin: c.round_unit_min, breakMinutes: c.break_minutes, breakAfterMin: c.break_after_min, legalHolidayWeekday: c.legal_holiday_weekday });

export type EmployeeAttendance = { employeeId: number; code: string; name: string; summary: PeriodSummary; days: DayResult[] };

/**
 * 顧問先 1 社・1 期間ぶんの集計。週40時間の判定のため期間の前の週の月曜から読み、期間外の日は結果から除く。
 * 退職者も、期間中に打刻があれば含める。
 */
export function clientAttendance(db: DatabaseSync, client: ClientRow, month: string, employeeId?: number): { from: string; to: string; rows: EmployeeAttendance[] } {
  const { from, to } = closingPeriod(month, client.closing_day);
  const winStart = fromJst(addDays(weekStartOf(from), -1), '00:00').toISOString();
  const winEnd = fromJst(addDays(to, 2), '00:00').toISOString();
  const punches = db.prepare(`SELECT p.employee_id AS eid, p.kind, p.at FROM punches p JOIN employees e ON e.id = p.employee_id
    WHERE e.client_id = ? AND p.voided_at IS NULL AND p.at >= ? AND p.at < ? ${employeeId ? 'AND e.id = ?' : ''} ORDER BY p.employee_id, p.at`).all(...([client.id, winStart, winEnd, ...(employeeId ? [employeeId] : [])] as number[] & string[])) as { eid: number; kind: Punch['kind']; at: string }[];
  const byEmp = new Map<number, Punch[]>();
  for (const p of punches) { const l = byEmp.get(p.eid) ?? []; l.push({ kind: p.kind, at: new Date(p.at) }); byEmp.set(p.eid, l); }
  const emps = db.prepare(`SELECT id, code, name, status FROM employees WHERE client_id = ? ${employeeId ? 'AND id = ?' : ''} ORDER BY code`).all(...([client.id, ...(employeeId ? [employeeId] : [])] as number[])) as { id: number; code: string; name: string; status: string }[];
  const rule = ruleOf(client);
  const rows: EmployeeAttendance[] = [];
  for (const e of emps) {
    const ps = byEmp.get(e.id);
    if (!ps && e.status === 'retired') continue;
    const days = applyWeeklyLimit(buildShifts(ps ?? []).map((s) => calcShift(s, rule))).filter((d) => d.workDate >= from && d.workDate <= to);
    rows.push({ employeeId: e.id, code: e.code, name: e.name, summary: summarizePeriod(days, from, to), days });
  }
  return { from, to, rows };
}
