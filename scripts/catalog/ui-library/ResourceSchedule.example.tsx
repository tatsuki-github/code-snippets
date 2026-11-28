import { useState } from "react";
import {
  ResourceSchedule,
  type ResourceEvent,
  type ScheduleResource,
} from "./ResourceSchedule";

const rooms: ScheduleResource[] = [
  { id: "a", label: "会議室 A", description: "8 名・モニターあり" },
  { id: "b", label: "会議室 B", description: "4 名" },
  { id: "c", label: "応接室", description: "6 名" },
  { id: "d", label: "オンライン用ブース", description: "1 名" },
];

const events: ResourceEvent[] = [
  { id: "1", resourceId: "a", title: "定例会議", start: "09:30", end: "10:30" },
  {
    id: "2",
    resourceId: "a",
    title: "採用面接",
    start: "10:00",
    end: "11:00",
    color: "amber",
  },
  {
    id: "3",
    resourceId: "a",
    title: "企画会議",
    start: "14:00",
    end: "15:30",
    color: "violet",
  },
  {
    id: "4",
    resourceId: "b",
    title: "1on1",
    start: "11:00",
    end: "11:30",
    color: "green",
  },
  {
    id: "5",
    resourceId: "c",
    title: "来客対応",
    start: "13:00",
    end: "14:00",
    color: "red",
  },
  {
    id: "6",
    resourceId: "d",
    title: "オンライン商談",
    start: "15:00",
    end: "16:00",
  },
];

export default function Demo() {
  const [msg, setMsg] = useState("");
  return (
    <div className="max-w-4xl space-y-2">
      <ResourceSchedule
        title="11月28日（土）の会議室"
        resources={rooms}
        events={events}
        now="12:20"
        onEventClick={(e) =>
          setMsg(`「${e.title}」（${e.start}〜${e.end}）を選択`)
        }
        onSlotClick={(r, t) => setMsg(`${r.label} を ${t} から予約`)}
      />
      <p className="text-sm text-slate-600">
        {msg || "予定か空き枠を押してください"}
      </p>
    </div>
  );
}
