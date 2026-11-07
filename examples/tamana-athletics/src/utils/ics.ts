/** iCalendar(RFC 5545)の1イベントを作る。Googleカレンダー・iPhoneの「カレンダーに追加」用。 */
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** 75オクテットを超える行を折り返す(継続行は先頭に半角スペース)。マルチバイト文字は途中で切らない。 */
export function foldLine(line: string): string {
	const enc = new TextEncoder();
	const out: string[] = [];
	let cur = "";
	let bytes = 0;
	for (const ch of line) {
		const n = enc.encode(ch).length;
		if (bytes + n > (out.length === 0 ? 75 : 74)) {
			out.push(cur);
			cur = "";
			bytes = 0;
		}
		cur += ch;
		bytes += n;
	}
	out.push(cur);
	return out.join("\r\n ");
}

export function buildIcs(e: { uid: string; title: string; start: Date; durationMinutes?: number; location?: string; description?: string; url?: string; now?: Date }): string {
	const end = new Date(e.start.getTime() + (e.durationMinutes ?? 120) * 60_000);
	const lines = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//tamana-athletics//events//JA",
		"CALSCALE:GREGORIAN",
		"BEGIN:VEVENT",
		`UID:${e.uid}`,
		`DTSTAMP:${utc(e.now ?? new Date())}`,
		`DTSTART:${utc(e.start)}`,
		`DTEND:${utc(end)}`,
		`SUMMARY:${esc(e.title)}`,
		...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
		...(e.description ? [`DESCRIPTION:${esc(e.description)}`] : []),
		...(e.url ? [`URL:${e.url}`] : []),
		"END:VEVENT",
		"END:VCALENDAR",
	];
	return lines.map(foldLine).join("\r\n") + "\r\n";
}
