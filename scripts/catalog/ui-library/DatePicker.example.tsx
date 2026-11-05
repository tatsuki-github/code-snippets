import { useState } from "react";
import { DatePicker } from "./DatePicker";

export default function Demo() {
  const [date, setDate] = useState<Date | null>(null);

  return (
    <div className="space-y-3">
      <DatePicker label="開始日" value={date} onChange={setDate} />
      <p className="text-sm text-slate-500">選択: {date ? date.toLocaleDateString("ja-JP") : "未選択"}（手入力も可）</p>
    </div>
  );
}
