import { useState } from "react";
import { YearCalendar, type YearEvent } from "./YearCalendar";

const events: YearEvent[] = [
  { date: "2026-01-09", title: "仕事始めの会" },
  { date: "2026-03-20", title: "決算説明会" },
  { date: "2026-04-01", title: "入社式" },
  { date: "2026-04-01", title: "新人研修" },
  { date: "2026-04-01", title: "歓迎会" },
  { date: "2026-07-17", title: "社内イベント" },
  { date: "2026-10-05", title: "展示会" },
  { date: "2026-11-20", title: "請求書の締め" },
  { date: "2026-12-25", title: "納会" },
];

export default function Demo() {
  const [picked, setPicked] = useState<string | null>(null);
  const titles = events.filter((e) => e.date === picked).map((e) => e.title);
  return (
    <div className="max-w-4xl space-y-3">
      <YearCalendar
        year={2026}
        today="2026-11-28"
        events={events}
        selected={picked}
        onSelect={setPicked}
        holidays={{
          "2026-01-01": "元日",
          "2026-05-05": "こどもの日",
          "2026-11-03": "文化の日",
          "2026-11-23": "勤労感謝の日",
        }}
      />
      <p className="text-sm text-slate-600">
        {picked
          ? `${picked}：${titles.length ? titles.join("、") : "予定なし"}`
          : "日付を選んでください"}
      </p>
    </div>
  );
}
