import assert from "node:assert/strict";
import { test } from "node:test";
import { entryState, eventDay } from "./eventDate.ts";
import { buildIcs, foldLine } from "./ics.ts";
import { parseJpDate } from "./wareki.ts";

test("日時(JST)から和暦・曜日を出す(元サイトの記載と一致)", () => {
	const d = eventDay("2026-11-29T10:20:00+09:00");
	assert.equal(d.wareki, "令和8年11月29日(日)"); // 元サイト: 令和8年11月29日（日）
	assert.equal(d.seireki, "2026年11月29日(日)");
	assert.equal(d.hhmm, "10:20");
	assert.equal(eventDay("2026-09-22T08:00:00+09:00").weekday, "火"); // 元サイト: 9月22日(火祝)
});

test("JSTの日付境界: UTCでは前日の23:30でも日本では翌日", () => {
	assert.equal(eventDay("2026-11-28T23:30:00-00:00").ymd, "2026-11-29");
});

test("元サイトに書かれた曜日と暦の曜日がずれていないか(全大会)", () => {
	const listed: Array<[string, string]> = [
		["2026-03-15", "日"], ["2025-11-30", "日"], ["2025-08-02", "土"], ["2025-03-09", "日"],
		["2024-11-24", "日"], ["2024-08-03", "土"], ["2024-03-10", "日"], ["2023-11-26", "日"],
		["2023-08-05", "土"], ["2023-03-12", "日"], ["2022-11-27", "日"],
	];
	for (const [ymd, wd] of listed) assert.equal(eventDay(`${ymd}T09:00:00+09:00`).weekday, wd, ymd);
	// 元サイトの結果ページは「2023年3月13日(日)」と書かれているが、3/13は月曜(スケジュールページは3/12)
	assert.equal(eventDay("2023-03-13T09:00:00+09:00").weekday, "月");
});

test("申込状態", () => {
	const dl = new Date("2026-11-16T23:59:00+09:00");
	assert.deepEqual(entryState(dl, new Date("2026-11-07T00:00:00+09:00")).state, "open");
	assert.equal(entryState(dl, new Date("2026-11-15T12:00:00+09:00")).state, "closing");
	assert.equal(entryState(dl, new Date("2026-11-16T23:00:00+09:00")).state, "closing"); // 当日いっぱいは受付中
	assert.equal(entryState(dl, new Date("2026-11-17T00:00:00+09:00")).state, "closed");
	assert.equal(entryState(null).state, "none");
});

test("人が書いた日付の表記ゆれ(原本どおりの全角・和暦)を取り込める", () => {
	assert.equal(parseJpDate("令和8年11月29日（日）"), "2026-11-29");
	assert.equal(parseJpDate("２０２６年９月２２日"), "2026-09-22");
	assert.throws(() => parseJpDate("11月29日"));
});

test("ICS: 折り返しは75オクテット以内で、日本語を壊さない", () => {
	const long = "第49回玉名市民マラソン大会".repeat(5);
	const folded = foldLine(`SUMMARY:${long}`);
	for (const l of folded.split("\r\n")) assert.ok(new TextEncoder().encode(l).length <= 75);
	assert.equal(folded.replace(/\r\n /g, ""), `SUMMARY:${long}`);
	const ics = buildIcs({ uid: "x@t", title: "A,B;C", start: new Date("2026-11-29T01:20:00Z"), now: new Date("2026-11-07T00:00:00Z") });
	assert.match(ics, /DTSTART:20261129T012000Z/);
	assert.match(ics, /SUMMARY:A\\,B\\;C/);
});
