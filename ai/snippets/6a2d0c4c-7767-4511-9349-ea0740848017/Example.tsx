import { useState } from "react";
import { TimeGrid, TimeValue } from "./TimeGrid";

const booked = ["10:00", "11:30", "14:00", "14:30"];

export default function Demo() {
  const [time, setTime] = useState<string | null>("13:00");
  return (
    <div className="flex max-w-md flex-col gap-3">
      <h3 className="text-sm font-semibold text-slate-800">
        面談の時間を選んでください（30 分枠）
      </h3>
      <TimeGrid
        aria-label="面談の開始時刻"
        startTime="09:00"
        endTime="17:00"
        interval={30}
        value={time}
        onChange={setTime}
        disableTime={(t) =>
          booked.includes(t) || t === "12:00" || t === "12:30"
        }
        allowDeselect
      />
      <p className="text-sm text-slate-600">
        選んだ枠: {time ? <TimeValue value={time} format="12h" /> : "未選択"}
        （灰色の枠は予約済み・休憩）
      </p>
    </div>
  );
}
