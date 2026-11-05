import { useState } from "react";
import { Calendar } from "./Calendar";

export default function Demo() {
  const [date, setDate] = useState<Date | null>(null);
  const min = new Date();
  min.setDate(min.getDate() - 3);

  return (
    <div className="space-y-3">
      <Calendar value={date} onChange={setDate} min={min} weekStartsOn={1} isDisabled={(d) => d.getDay() === 0} />
      <p className="text-sm text-slate-500">選択: {date ? date.toLocaleDateString("ja-JP") : "未選択"}（3日前より前と日曜は選べません）</p>
    </div>
  );
}
