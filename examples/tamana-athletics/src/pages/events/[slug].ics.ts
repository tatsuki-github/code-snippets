import type { APIRoute } from "astro";
import { getEmDashEntry } from "emdash";
import { buildIcs } from "../../utils/ics";

export const GET: APIRoute = async ({ params, url }) => {
	const { entry: ev } = await getEmDashEntry("events", params.slug ?? "");
	if (!ev) return new Response("not found", { status: 404 });
	const ics = buildIcs({
		uid: `${ev.id}@tamana-athletics`,
		title: ev.data.title,
		start: new Date(ev.data.starts_at),
		location: ev.data.venue,
		description: ev.data.summary,
		url: new URL(`/events/${ev.id}`, url.origin).href,
	});
	return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${ev.id}.ics"` } });
};
