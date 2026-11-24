import { useState } from "react";
import { DateRangePicker, type DateRange } from "./DateRangePicker";

export default function Demo() {
  const [range, setRange] = useState<DateRange>({ start: "", end: "" });
  return <DateRangePicker value={range} onChange={setRange} maxDays={31} weekStartsOn={1} />;
}
