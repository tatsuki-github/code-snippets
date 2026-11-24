import { useState } from "react";
import { TimePicker } from "./TimePicker";

export default function Demo() {
  const [start, setStart] = useState("10:00");
  const [end, setEnd] = useState("");
  return (
    <div className="flex items-start gap-4">
      <TimePicker label="開始" value={start} onChange={setStart} step={15} min="09:00" max="18:00" />
      <TimePicker label="終了" value={end} onChange={setEnd} step={15} min={start || "09:00"} max="18:00" />
    </div>
  );
}
