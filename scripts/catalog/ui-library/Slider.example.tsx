import { useState } from "react";
import { Slider } from "./Slider";

export default function Demo() {
  const [volume, setVolume] = useState(40);
  const [price, setPrice] = useState(3000);

  return (
    <div className="max-w-sm space-y-6">
      <Slider label="音量" value={volume} onChange={setVolume} formatValue={(v) => `${v}%`} />
      <Slider
        label="予算"
        min={0}
        max={10000}
        step={500}
        value={price}
        onChange={setPrice}
        formatValue={(v) => `¥${v.toLocaleString()}`}
      />
    </div>
  );
}
