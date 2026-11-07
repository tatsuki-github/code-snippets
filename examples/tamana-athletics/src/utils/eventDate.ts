import { jstYmdParts, JST_OFFSET_MS } from "./jstCalendar.ts";
import { toWareki } from "./wareki.ts";

const WEEK = ["日", "月", "火", "水", "木", "金", "土"] as const;

export type EventDay = {
	year: number;
	month: number;
	day: number;
	ymd: string;
	weekday: (typeof WEEK)[number];
	/** 2026年11月29日(日) */
	seireki: string;
	/** 令和8年11月29日(日) */
	wareki: string;
	hhmm: string;
};

/** 日時(ISO)を日本時間の日付・曜日・和暦に直す。サーバーのTZに依存しない。 */
export function eventDay(iso: Date | string): EventDay {
	const d = typeof iso === "string" ? new Date(iso) : iso;
	if (Number.isNaN(d.getTime())) throw new RangeError("invalid date");
	const { year, month, day } = jstYmdParts(d);
	const jst = new Date(d.getTime() + JST_OFFSET_MS);
	const weekday = WEEK[jst.getUTCDay()]!;
	const ymd = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
	const hhmm = `${jst.getUTCHours()}:${String(jst.getUTCMinutes()).padStart(2, "0")}`;
	return {
		year,
		month,
		day,
		ymd,
		weekday,
		seireki: `${year}年${month}月${day}日(${weekday})`,
		wareki: `${toWareki(ymd).text}(${weekday})`,
		hhmm,
	};
}

export type EntryState =
	| { state: "none" }
	| { state: "open"; daysLeft: number }
	| { state: "closing"; daysLeft: number }
	| { state: "closed" };

/** 申込受付の状態。締切の当日いっぱいは受付中、残り3日以内は「まもなく締切」。 */
export function entryState(deadline: Date | string | null | undefined, now: Date = new Date()): EntryState {
	if (!deadline) return { state: "none" };
	const end = typeof deadline === "string" ? new Date(deadline) : deadline;
	if (Number.isNaN(end.getTime())) return { state: "none" };
	if (now.getTime() > end.getTime()) return { state: "closed" };
	const daysLeft = Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
	return daysLeft <= 3 ? { state: "closing", daysLeft } : { state: "open", daysLeft };
}

export const KIND_LABEL: Record<string, string> = {
	race: "大会",
	practice: "練習会",
	external: "他団体主催",
};
