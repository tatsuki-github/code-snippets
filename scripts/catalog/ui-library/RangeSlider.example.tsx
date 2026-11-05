import { useState } from "react";
import { RangeSlider } from "./RangeSlider";

export default function Demo() {
  const [price, setPrice] = useState<[number, number]>([2000, 8000]);

  return (
    <div className="max-w-sm">
      <RangeSlider label="価格帯" min={0} max={10000} step={100} minGap={500} value={price} onChange={setPrice} formatValue={(n) => `¥${n.toLocaleString()}`} />
    </div>
  );
}
