import { useState } from "react";
import { MonthPicker } from "./MonthPicker";

export default function Demo() {
  const [month, setMonth] = useState<string | null>("2026-03");
  const [year, setYear] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap gap-6">
      <MonthPicker label="請求月" value={month} onChange={setMonth} min="2024-04" max="2027-03" />
      <MonthPicker label="決算年度" mode="year" value={year} onChange={setYear} min="2015" max="2030" />
    </div>
  );
}
