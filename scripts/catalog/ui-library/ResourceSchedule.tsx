/**
 * ResourceSchedule — 人・部屋・設備などの資源ごとに 1 行、横に時間を取って予定を並べる予定表（会議室の空き状況・シフト表）
 *
 * 設計参考: Mantine ResourcesSchedule / ResourcesDayView, FullCalendar resourceTimeline
 * - 横軸は startHour〜endHour。予定の左端・幅は時間の割合で決める（timePercent は純粋関数で export）
 * - 同じ資源で時間が重なる予定は、行の中で段を分けて縦に積む（assignLanes。空いている一番上の段へ詰める）
 * - 現在時刻の縦線を引く（now で渡すか、描画後に端末の時計から取り 1 分ごとに更新。SSR 安全）
 * - 各行は role="group"（資源名と件数）。予定はボタンで onEventClick、空き枠のボタンで onSlotClick（slotMinutes 刻み）
 */

import { useEffect, useState } from "react";

export interface ScheduleResource {
  id: string;
  label: string;
  /** 補足（定員・役割など） */
  description?: string;
}

export interface ResourceEvent {
  id: string;
  resourceId: string;
  title: string;
  /** "HH:mm" */
  start: string;
  /** "HH:mm" */
  end: string;
  color?: "blue" | "green" | "amber" | "red" | "violet" | "slate";
}

const COLOR = {
  blue: "border-blue-500 bg-blue-100 text-blue-900 hover:bg-blue-200",
  green:
    "border-emerald-500 bg-emerald-100 text-emerald-900 hover:bg-emerald-200",
  amber: "border-amber-500 bg-amber-100 text-amber-900 hover:bg-amber-200",
  red: "border-red-500 bg-red-100 text-red-900 hover:bg-red-200",
  violet: "border-violet-500 bg-violet-100 text-violet-900 hover:bg-violet-200",
  slate: "border-slate-500 bg-slate-200 text-slate-900 hover:bg-slate-300",
} as const;

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** 時刻 "HH:mm" が startHour〜endHour のどこにあるか（0〜100、範囲外は端に寄せる） */
export function timePercent(
  t: string,
  startHour: number,
  endHour: number,
): number {
  const span = (endHour - startHour) * 60;
  if (span <= 0) return 0;
  return Math.min(100, Math.max(0, ((toMin(t) - startHour * 60) / span) * 100));
}

/** 重なる予定を段に分ける。返り値は入力と同じ順の段番号と、全体の段数 */
export function assignLanes(items: { start: string; end: string }[]): {
  lanes: number[];
  count: number;
} {
  const order = items
    .map((_, i) => i)
    .sort(
      (a, b) =>
        toMin(items[a].start) - toMin(items[b].start) ||
        toMin(items[b].end) - toMin(items[a].end),
    );
  const ends: number[] = [];
  const lanes = Array<number>(items.length).fill(0);
  for (const i of order) {
    const s = toMin(items[i].start);
    let lane = ends.findIndex((e) => e <= s);
    if (lane < 0) {
      lane = ends.length;
      ends.push(0);
    }
    ends[lane] = toMin(items[i].end);
    lanes[i] = lane;
  }
  return { lanes, count: Math.max(1, ends.length) };
}

export interface ResourceScheduleProps {
  resources: ScheduleResource[];
  events: ResourceEvent[];
  /** 見出し（日付など） */
  title?: string;
  startHour?: number;
  endHour?: number;
  /** 空き枠ボタンの刻み（分） */
  slotMinutes?: number;
  /** 1 時間の幅（px） */
  hourWidth?: number;
  laneHeight?: number;
  /** 現在時刻 "HH:mm"（テスト・SSR 用に固定できる） */
  now?: string;
  showNow?: boolean;
  onEventClick?: (event: ResourceEvent) => void;
  /** 空き枠を押したとき（資源と開始時刻 "HH:mm"） */
  onSlotClick?: (resource: ScheduleResource, time: string) => void;
  className?: string;
}

function useClock(now?: string) {
  const [clock, setClock] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (now !== undefined) return;
    const tick = () => {
      const d = new Date();
      setClock(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
    };
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [now]);
  return now ?? clock;
}

export function ResourceSchedule({
  resources,
  events,
  title,
  startHour = 9,
  endHour = 18,
  slotMinutes = 30,
  hourWidth = 88,
  laneHeight = 36,
  now,
  showNow = true,
  onEventClick,
  onSlotClick,
  className = "",
}: ResourceScheduleProps) {
  const clock = useClock(now);
  const hours = Array.from(
    { length: endHour - startHour },
    (_, i) => startHour + i,
  );
  const timelineW = (endHour - startHour) * hourWidth;
  const slots = Array.from(
    { length: Math.floor(((endHour - startHour) * 60) / slotMinutes) },
    (_, i) => startHour * 60 + i * slotMinutes,
  );
  const nowPct =
    clock && toMin(clock) >= startHour * 60 && toMin(clock) <= endHour * 60
      ? timePercent(clock, startHour, endHour)
      : null;
  return (
    <section
      className={["w-full", className].join(" ")}
      aria-label={title ?? "資源ごとの予定表"}
    >
      {title && (
        <h2 className="mb-2 text-lg font-semibold text-slate-900">{title}</h2>
      )}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <div style={{ width: 160 + timelineW }}>
          <div className="flex border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <div className="w-40 shrink-0 px-3 py-1.5 font-medium">資源</div>
            <div
              aria-hidden
              className="relative flex"
              style={{ width: timelineW }}
            >
              {hours.map((h) => (
                <div
                  key={h}
                  className="border-l border-slate-200 px-1 py-1.5 tabular-nums"
                  style={{ width: hourWidth }}
                >
                  {pad(h)}:00
                </div>
              ))}
            </div>
          </div>
          {resources.map((r) => {
            const own = events.filter(
              (e) =>
                e.resourceId === r.id &&
                toMin(e.end) > startHour * 60 &&
                toMin(e.start) < endHour * 60,
            );
            const { lanes, count } = assignLanes(own);
            const rowH = count * laneHeight + 8;
            return (
              <div
                key={r.id}
                role="group"
                aria-label={`${r.label}、予定 ${own.length} 件`}
                className="flex border-b border-slate-100 last:border-b-0"
              >
                <div className="w-40 shrink-0 px-3 py-2">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {r.label}
                  </p>
                  {r.description && (
                    <p className="truncate text-xs text-slate-500">
                      {r.description}
                    </p>
                  )}
                </div>
                <div
                  className="relative"
                  style={{ width: timelineW, height: rowH }}
                >
                  {hours.map((h, i) => (
                    <div
                      key={h}
                      aria-hidden
                      className="absolute inset-y-0 border-l border-slate-100"
                      style={{ left: i * hourWidth }}
                    />
                  ))}
                  {onSlotClick &&
                    slots.map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-label={`${r.label} ${hm(m)} から予約`}
                        onClick={() => onSlotClick(r, hm(m))}
                        className="absolute inset-y-0 opacity-0 hover:bg-blue-50 hover:opacity-100 focus-visible:bg-blue-50 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                        style={{
                          left: ((m - startHour * 60) / 60) * hourWidth,
                          width: (slotMinutes / 60) * hourWidth,
                        }}
                      >
                        <span aria-hidden className="text-xs text-blue-700">
                          ＋
                        </span>
                      </button>
                    ))}
                  {own.map((e, i) => {
                    const left = timePercent(e.start, startHour, endHour);
                    const width = Math.max(
                      1,
                      timePercent(e.end, startHour, endHour) - left,
                    );
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => onEventClick?.(e)}
                        aria-label={`${r.label} ${e.start}〜${e.end} ${e.title}`}
                        className={[
                          "absolute z-[1] overflow-hidden rounded border-l-4 px-1.5 text-left text-[11px] leading-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                          COLOR[e.color ?? "blue"],
                        ].join(" ")}
                        style={{
                          left: `calc(${left}% + 1px)`,
                          width: `calc(${width}% - 2px)`,
                          top: 4 + lanes[i] * laneHeight,
                          height: laneHeight - 4,
                        }}
                      >
                        <span className="block truncate font-semibold">
                          {e.title}
                        </span>
                        <span className="block truncate tabular-nums opacity-75">
                          {e.start}〜{e.end}
                        </span>
                      </button>
                    );
                  })}
                  {showNow && nowPct !== null && (
                    <div
                      aria-hidden
                      data-now-line
                      className="pointer-events-none absolute inset-y-0 z-[2] border-l-2 border-red-500"
                      style={{ left: `${nowPct}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
