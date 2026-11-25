import { useState } from "react";
import { EventCalendar, type CalendarEvent } from "./EventCalendar";

const events: CalendarEvent[] = [
  { id: "1", title: "定例会議", start: "2026-11-02", time: "10:00" },
  { id: "2", title: "展示会", start: "2026-11-10", end: "2026-11-12", color: "violet" },
  { id: "3", title: "請求書の締め", start: "2026-11-20", color: "red" },
  { id: "4", title: "A 社 訪問", start: "2026-11-20", time: "14:00", color: "green" },
  { id: "5", title: "採用面接", start: "2026-11-20", time: "16:00", color: "amber" },
  { id: "6", title: "勉強会", start: "2026-11-20", time: "18:30" },
];

export default function Demo() {
  const [picked, setPicked] = useState("");
  return (
    <div className="max-w-3xl space-y-2">
      <EventCalendar
        events={events}
        today="2026-11-25"
        holidays={{ "2026-11-03": "文化の日", "2026-11-23": "勤労感謝の日" }}
        onDateClick={(d) => setPicked(`${d} を選択`)}
        onEventClick={(e) => setPicked(`予定「${e.title}」を選択`)}
      />
      <p className="text-sm text-slate-600">{picked || "日付か予定を選んでください"}</p>
    </div>
  );
}
