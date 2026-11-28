import { useState } from "react";
import { MiniCalendar } from "./MiniCalendar";

export default function Demo() {
  const [date, setDate] = useState<Date | null>(new Date(2026, 11, 4));
  return (
    <div className="flex flex-col gap-3">
      <MiniCalendar
        aria-label="来店日"
        value={date}
        onChange={setDate}
        defaultStartDate={new Date(2026, 11, 1)}
        min={new Date(2026, 10, 24)}
        max={new Date(2027, 0, 31)}
      />
      <p className="text-sm text-slate-600">
        来店日:{" "}
        {date
          ? date.toLocaleDateString("ja-JP", { dateStyle: "full" })
          : "未選択"}
      </p>
    </div>
  );
}
