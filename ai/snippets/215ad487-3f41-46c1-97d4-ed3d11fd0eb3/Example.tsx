import { useState } from "react";
import { AngleSlider } from "./AngleSlider";

const compass = [
  { value: 0, label: "北" },
  { value: 90, label: "東" },
  { value: 180, label: "南" },
  { value: 270, label: "西" },
];

export default function Demo() {
  const [angle, setAngle] = useState(135);
  const [wind, setWind] = useState(90);
  return (
    <div className="flex flex-wrap items-center gap-8">
      <div className="flex flex-col items-center gap-2">
        <AngleSlider
          aria-label="グラデーションの角度"
          value={angle}
          onChange={setAngle}
          step={5}
          size={140}
          marks={[0, 45, 90, 135, 180, 225, 270, 315].map((value) => ({
            value,
          }))}
        />
        <div
          aria-hidden="true"
          className="h-10 w-40 rounded-md"
          style={{
            backgroundImage: `linear-gradient(${angle}deg, #6366f1, #ec4899)`,
          }}
        />
        <span className="text-xs text-slate-500">
          5° 刻み（ドラッグか矢印キー）
        </span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <AngleSlider
          aria-label="風向き"
          value={wind}
          onChange={setWind}
          marks={compass}
          restrictToMarks
          size={140}
          formatLabel={(a) =>
            compass.find((c) => c.value === a)?.label ?? `${a}°`
          }
        />
        <span className="text-xs text-slate-500">
          目盛りだけを選べる（方位）
        </span>
      </div>
    </div>
  );
}
