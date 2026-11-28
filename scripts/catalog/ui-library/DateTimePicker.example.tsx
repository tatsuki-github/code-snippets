import { useState } from "react";
import { DateTimePicker } from "./DateTimePicker";

export default function Demo() {
  const [value, setValue] = useState<Date | null>(
    new Date(2026, 11, 3, 14, 30),
  );
  return (
    <div className="flex min-h-[460px] flex-col gap-3">
      <DateTimePicker
        label="打ち合わせの日時"
        value={value}
        onChange={setValue}
        minuteStep={15}
        min={new Date(2026, 0, 1, 9, 0)}
        max={new Date(2027, 11, 31, 18, 0)}
        clearable
      />
      <p className="text-sm text-slate-600">
        選んだ日時: {value ? value.toLocaleString("ja-JP") : "未選択"}
      </p>
    </div>
  );
}
