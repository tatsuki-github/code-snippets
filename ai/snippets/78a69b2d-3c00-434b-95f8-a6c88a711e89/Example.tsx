import { useState } from "react";
import {
  AgendaView,
  DayView,
  WeekView,
  type ScheduleEvent,
} from "./WeekSchedule";

const events: ScheduleEvent[] = [
  {
    id: "1",
    title: "朝会",
    start: "2026-11-23T09:00",
    end: "2026-11-23T09:30",
    color: "slate",
  },
  {
    id: "2",
    title: "設計レビュー",
    start: "2026-11-24T10:00",
    end: "2026-11-24T12:00",
    color: "violet",
    location: "会議室 A",
  },
  {
    id: "3",
    title: "山田さんと 1on1",
    start: "2026-11-24T11:00",
    end: "2026-11-24T11:30",
    color: "green",
  },
  {
    id: "4",
    title: "顧客打ち合わせ",
    start: "2026-11-24T11:15",
    end: "2026-11-24T12:30",
    color: "amber",
    location: "オンライン",
  },
  {
    id: "5",
    title: "勉強会",
    start: "2026-11-25T17:00",
    end: "2026-11-25T18:30",
  },
  {
    id: "6",
    title: "出張（大阪）",
    start: "2026-11-26T13:00",
    end: "2026-11-27T12:00",
    color: "red",
  },
  {
    id: "7",
    title: "週次報告",
    start: "2026-11-27T15:00",
    end: "2026-11-27T16:00",
  },
];

const VIEWS = [
  { value: "week", label: "週" },
  { value: "day", label: "日" },
  { value: "agenda", label: "一覧" },
] as const;

export default function Demo() {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("week");
  const [picked, setPicked] = useState("");
  const onEventClick = (e: ScheduleEvent) => setPicked(`「${e.title}」を選択`);
  return (
    <div className="max-w-4xl space-y-3">
      <div
        role="group"
        aria-label="表示の切り替え"
        className="inline-flex rounded-md border border-slate-300 p-0.5"
      >
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            aria-pressed={view === v.value}
            onClick={() => setView(v.value)}
            className={[
              "rounded px-3 py-1 text-xs",
              view === v.value
                ? "bg-slate-900 text-white"
                : "text-slate-700 hover:bg-slate-100",
            ].join(" ")}
          >
            {v.label}
          </button>
        ))}
      </div>
      {view === "week" && (
        <WeekView
          events={events}
          date="2026-11-24"
          now="2026-11-24T11:40"
          onEventClick={onEventClick}
        />
      )}
      {view === "day" && (
        <DayView
          events={events}
          date="2026-11-24"
          now="2026-11-24T11:40"
          startHour={9}
          endHour={19}
          onEventClick={onEventClick}
        />
      )}
      {view === "agenda" && (
        <AgendaView
          events={events}
          from="2026-11-23"
          days={7}
          onEventClick={onEventClick}
        />
      )}
      <p className="text-sm text-slate-600">
        {picked || "予定を押すと選択できます"}
      </p>
    </div>
  );
}
