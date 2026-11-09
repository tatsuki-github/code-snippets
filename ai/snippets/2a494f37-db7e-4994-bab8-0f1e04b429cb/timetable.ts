/**
 * 時刻表の検索（鉄道・バス・フェリー）。25:30 のように 24 時を超える時刻（運行日の続き）と、平日／土曜／休日のダイヤを正しく扱う。
 * - 時刻は「運行日の始まりからの分」で持つ。25:30 は翌日の 1:30 の発車だが、運行日は前日のダイヤに属する
 * - nextDepartures: いまの日時（暦の日付と時刻）以降の発車を、前日の運行日（深夜の続き）も含めて近い順に返す。暦の日付と時刻に直して返す
 * - lastDeparture: ある運行日の終電（最も遅い発車）。深夜 0 時を過ぎても同じ運行日として扱う
 * ダイヤの種類は dayType(運行日) で呼び出し側が決める（祝日・年末年始の臨時ダイヤなど）。日付は 'YYYY-MM-DD'（日本時間）。
 */
export type Trip = { id: string; route: string; dest: string; /** 運行日の始まりからの分（0〜2879） */ minutes: number; dayTypes: readonly string[] };
export type Departure = { trip: Trip; serviceDate: string; /** 暦の日付と時刻 */ date: string; time: string; waitMin: number };

const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/** "25:30" → 1530。0:00〜47:59 を受ける（48 時以降は例外）。 */
export function parseServiceTime(s: string): number {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(s.trim());
  if (!m) throw new RangeError(`invalid time: ${s}`);
  const h = Number(m[1]);
  if (h > 47) throw new RangeError(`hour must be 0-47: ${s}`);
  return h * 60 + Number(m[2]);
}
/** 1530 → "25:30"（運行日の表記）。 */
export function formatServiceTime(minutes: number): string {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 48 * 60) throw new RangeError('minutes must be 0-2879');
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
const wall = (abs: number): { date: string; time: string } => {
  const d = Math.floor(abs / 1440);
  const m = abs - d * 1440;
  return { date: dateOf(d), time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` };
};

export function nextDepartures(trips: readonly Trip[], at: { date: string; time: string }, o: { dayType: (serviceDate: string) => string; count?: number; withinMin?: number; route?: string }): Departure[] {
  const today = dayNum(at.date);
  const nowMin = parseServiceTime(at.time);
  if (nowMin >= 24 * 60) throw new RangeError('at.time must be a wall-clock time (00:00-23:59)');
  const now = today * 1440 + nowMin;
  const out: { abs: number; trip: Trip; serviceDay: number }[] = [];
  // 前日の運行日（深夜の続き）、当日、翌日の運行日の始まり（検索の窓が日をまたぐ場合）
  for (const sd of [today - 1, today, today + 1]) {
    const type = o.dayType(dateOf(sd));
    for (const trip of trips) {
      if (o.route !== undefined && trip.route !== o.route) continue;
      if (!trip.dayTypes.includes(type)) continue;
      const abs = sd * 1440 + trip.minutes;
      if (abs < now) continue;
      if (o.withinMin !== undefined && abs - now > o.withinMin) continue;
      out.push({ abs, trip, serviceDay: sd });
    }
  }
  out.sort((a, b) => a.abs - b.abs || (a.trip.id < b.trip.id ? -1 : a.trip.id > b.trip.id ? 1 : 0));
  // 同じ便が 2 つの運行日に出ることはない（運行日が違えば別の発車）
  return out.slice(0, o.count ?? 5).map((x) => ({ trip: x.trip, serviceDate: dateOf(x.serviceDay), ...wall(x.abs), waitMin: x.abs - now }));
}

/** 運行日 serviceDate の終電（最も遅い発車）。無ければ null。 */
export function lastDeparture(trips: readonly Trip[], serviceDate: string, o: { dayType: (serviceDate: string) => string; route?: string }): Departure | null {
  dayNum(serviceDate);
  const type = o.dayType(serviceDate);
  const list = trips.filter((t) => t.dayTypes.includes(type) && (o.route === undefined || t.route === o.route));
  if (list.length === 0) return null;
  const last = list.reduce((m, t) => (t.minutes > m.minutes || (t.minutes === m.minutes && t.id > m.id) ? t : m));
  return { trip: last, serviceDate, ...wall(dayNum(serviceDate) * 1440 + last.minutes), waitMin: 0 };
}
