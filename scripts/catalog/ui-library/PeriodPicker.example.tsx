import { useState } from "react";
import {
  Period,
  QuarterPicker,
  QuarterValue,
  WeekPicker,
} from "./PeriodPicker";

const fmt = (d: Date) =>
  d.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" });

export default function Demo() {
  const [week, setWeek] = useState<(Period & { week: number }) | null>(null);
  const [quarter, setQuarter] = useState<(QuarterValue & Period) | null>({
    year: 2026,
    quarter: 3,
    start: new Date(2026, 9, 1),
    end: new Date(2026, 11, 31),
  });
  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex flex-col gap-2">
        <WeekPicker value={week} onChange={setWeek} />
        <p className="text-sm text-slate-600">
          週報の対象:{" "}
          {week
            ? `第${week.week}週（${fmt(week.start)}〜${fmt(week.end)}）`
            : "未選択"}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <QuarterPicker
          value={quarter}
          onChange={setQuarter}
          fiscalStartMonth={4}
          minYear={2020}
          maxYear={2030}
        />
        <p className="text-sm text-slate-600">
          集計期間:{" "}
          {quarter
            ? `${quarter.year}年度 Q${quarter.quarter}（${quarter.start.toLocaleDateString("ja-JP")}〜${quarter.end.toLocaleDateString("ja-JP")}）`
            : "未選択"}
        </p>
      </div>
    </div>
  );
}
