import { useState } from "react";
import { NumberInput } from "./NumberInput";

export default function Demo() {
  const [qty, setQty] = useState(1);
  const [temp, setTemp] = useState(20);

  return (
    <div className="space-y-4">
      <NumberInput label="数量（1〜10）" value={qty} onChange={setQty} min={1} max={10} />
      <NumberInput label="温度（5刻み）" value={temp} onChange={setTemp} step={5} min={-20} max={50} />
    </div>
  );
}
