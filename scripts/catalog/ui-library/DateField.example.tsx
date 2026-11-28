import { useState } from "react";
import { DateField, TimeField } from "./DateField";

export default function Demo() {
  const [date, setDate] = useState<Date | null>(new Date(2026, 3, 1));
  const [start, setStart] = useState<string | null>("09:30");
  const [end, setEnd] = useState<string | null>("18:00:00");
  return (
    <div className="flex max-w-md flex-col gap-5">
      <DateField
        label="入社日"
        value={date}
        onChange={setDate}
        min={new Date(2020, 0, 1)}
        max={new Date(2030, 11, 31)}
        description="区切りを選んで数字を打つか、↑↓ で増減します（2020〜2030 年）"
      />
      <div className="flex flex-wrap gap-4">
        <TimeField label="始業（24 時間）" value={start} onChange={setStart} />
        <TimeField
          label="終業（12 時間・秒あり）"
          value={end}
          onChange={setEnd}
          hourCycle={12}
          withSeconds
        />
      </div>
      <p className="text-sm text-slate-600">
        値: {date ? date.toLocaleDateString("ja-JP") : "未入力"} ／{" "}
        {start ?? "未入力"} 〜 {end ?? "未入力"}
      </p>
    </div>
  );
}
