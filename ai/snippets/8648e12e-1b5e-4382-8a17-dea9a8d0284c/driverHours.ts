/**
 * トラック運転者の拘束時間・休息期間・運転時間の点検（改善基準告示。2024 年 4 月施行の数値）。日々の始業・終業・休憩・運転時間から、
 * 1 日の拘束時間、休息期間、1 か月の拘束時間、運転時間の 2 日平均・2 週平均を計算し、違反と注意を一覧にする。外部ライブラリ不要。
 * 法令の数値は変わるので、使う前に最新の告示と、労使協定の内容に合わせて LIMITS を確かめること。
 */
export const LIMITS = {
  dailyBindWarnMin: 13 * 60, // 1 日の拘束時間: 原則 13 時間以内
  dailyBindMaxMin: 15 * 60, // 上限 15 時間（14 時間超は 1 週間に 2 回までが目安）
  over14PerWeek: 2,
  restWarnMin: 11 * 60, // 休息期間: 継続 11 時間以上与えるよう努める
  restMinMin: 9 * 60, // 継続 9 時間を下回らない
  monthlyBindMin: 284 * 60, // 1 か月の拘束時間: 原則 284 時間（労使協定で 310 時間まで・年 3,300 時間以内）
  drivingTwoDayAvgMin: 9 * 60, // 運転時間: 2 日平均 1 日 9 時間以内
  drivingTwoWeekAvgMin: 44 * 60, // 2 週平均 1 週 44 時間以内
} as const;

export type DayLog = { date: string; start: string; end: string; breakMin: number; drivingMin: number }; // end が start より前なら翌日の終業
export type Finding = { level: 'violation' | 'warning'; date: string; rule: string; detail: string };

const hm = (t: string) => {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(t);
  if (!m) throw new RangeError(`時刻は HH:mm にしてください: ${t}`);
  return Number(m[1]) * 60 + Number(m[2]);
};
const dayNum = (d: string) => {
  const t = Date.parse(`${d}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(t)) throw new RangeError(`日付は YYYY-MM-DD にしてください: ${d}`);
  return t / 86_400_000;
};
const fmtH = (min: number) => `${Math.floor(min / 60)}時間${String(Math.round(min % 60)).padStart(2, '0')}分`;

/** 1 日の拘束時間（分）: 始業から終業まで（休憩も含む）。終業が始業より前なら翌日 */
export function bindMinutes(d: DayLog): number {
  const s = hm(d.start), e = hm(d.end);
  return e >= s ? e - s : e + 1440 - s;
}

export function checkDriverHours(days: DayLog[], limits: typeof LIMITS = LIMITS): { findings: Finding[]; monthlyBindMin: number; daily: { date: string; bindMin: number; restBeforeMin: number | null }[] } {
  const logs = [...days].sort((a, b) => dayNum(a.date) - dayNum(b.date));
  for (const d of logs) if (!(d.breakMin >= 0) || !(d.drivingMin >= 0) || d.drivingMin + d.breakMin > bindMinutes(d)) throw new RangeError(`休憩・運転の時間が拘束時間を超えています: ${d.date}`);
  const findings: Finding[] = [];
  const daily = logs.map((d, i) => {
    const bind = bindMinutes(d);
    const prev = logs[i - 1];
    let rest: number | null = null;
    if (prev && dayNum(d.date) - dayNum(prev.date) === 1) {
      const prevEnd = (hm(prev.end) < hm(prev.start) ? 1440 + hm(prev.end) : hm(prev.end)) - 1440; // 前日の終業を「この日の 0 時からの分」へ（負なら前日のうち）
      rest = hm(d.start) - prevEnd;
    }
    if (bind > limits.dailyBindMaxMin) findings.push({ level: 'violation', date: d.date, rule: '1日の拘束時間の上限', detail: `${fmtH(bind)}（上限 ${fmtH(limits.dailyBindMaxMin)}）` });
    else if (bind > limits.dailyBindWarnMin) findings.push({ level: 'warning', date: d.date, rule: '1日の拘束時間（13時間超）', detail: `${fmtH(bind)}（原則 ${fmtH(limits.dailyBindWarnMin)} 以内）` });
    if (rest !== null && rest < limits.restMinMin) findings.push({ level: 'violation', date: d.date, rule: '休息期間の下限', detail: `${fmtH(rest)}（${fmtH(limits.restMinMin)} を下回れない）` });
    else if (rest !== null && rest < limits.restWarnMin) findings.push({ level: 'warning', date: d.date, rule: '休息期間（11時間未満）', detail: `${fmtH(rest)}（継続 ${fmtH(limits.restWarnMin)} 以上が基本）` });
    return { date: d.date, bindMin: bind, restBeforeMin: rest };
  });
  // 14 時間超が 1 週間（暦日 7 日）に 3 回以上
  logs.forEach((d, i) => {
    const week = daily.filter((x, j) => j <= i && dayNum(d.date) - dayNum(x.date) < 7 && x.bindMin > 14 * 60);
    if (daily[i]!.bindMin > 14 * 60 && week.length > limits.over14PerWeek) findings.push({ level: 'warning', date: d.date, rule: '14時間超の回数', detail: `直近 7 日で ${week.length} 回（${limits.over14PerWeek} 回までが目安）` });
  });
  const monthlyBindMin = daily.reduce((s, x) => s + x.bindMin, 0);
  if (monthlyBindMin > limits.monthlyBindMin) findings.push({ level: 'violation', date: logs.at(-1)?.date ?? '', rule: '1か月の拘束時間', detail: `${fmtH(monthlyBindMin)}（原則 ${fmtH(limits.monthlyBindMin)}。労使協定で延長できる場合がある）` });
  // 運転時間の 2 日平均（連続する日どうし）
  for (let i = 1; i < logs.length; i++) {
    if (dayNum(logs[i]!.date) - dayNum(logs[i - 1]!.date) !== 1) continue;
    const avg = (logs[i]!.drivingMin + logs[i - 1]!.drivingMin) / 2;
    if (avg > limits.drivingTwoDayAvgMin) findings.push({ level: 'violation', date: logs[i]!.date, rule: '運転時間の2日平均', detail: `${fmtH(avg)}（${fmtH(limits.drivingTwoDayAvgMin)} 以内）` });
  }
  // 運転時間の 2 週平均（14 日の合計を 2 で割って 1 週あたり）
  logs.forEach((d, i) => {
    const win = logs.filter((x, j) => j <= i && dayNum(d.date) - dayNum(x.date) < 14);
    if (dayNum(d.date) - dayNum(logs[0]!.date) < 13) return; // 14 日分そろってから
    const perWeek = win.reduce((s, x) => s + x.drivingMin, 0) / 2;
    if (perWeek > limits.drivingTwoWeekAvgMin) findings.push({ level: 'violation', date: d.date, rule: '運転時間の2週平均', detail: `1週あたり ${fmtH(perWeek)}（${fmtH(limits.drivingTwoWeekAvgMin)} 以内）` });
  });
  return { findings, monthlyBindMin, daily };
}

/** 連続運転 4 時間以内（運転の中断は 1 回 10 分以上・合計 30 分以上）。運転と休憩の並び（分）から、違反の箇所を返す */
export function checkContinuousDriving(segments: { type: 'drive' | 'break'; min: number }[]): { ok: boolean; at: number | null } {
  let drive = 0, breaks = 0;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]!;
    if (s.type === 'drive') { drive += s.min; if (drive > 240) return { ok: false, at: i }; continue; }
    if (s.min >= 30) { drive = 0; breaks = 0; } // 30 分以上の休憩で連続運転はリセット
    else if (s.min >= 10) { breaks += s.min; if (breaks >= 30) { drive = 0; breaks = 0; } } // 10 分以上の休憩を分けて合計 30 分以上
    // 10 分未満の休憩は中断と認めない
  }
  return { ok: true, at: null };
}
