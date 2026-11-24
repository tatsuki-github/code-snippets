import { useState } from "react";
import { CurrencyInput } from "./CurrencyInput";

export default function Demo() {
  const [amount, setAmount] = useState<number | null>(120000);
  const [rate, setRate] = useState<number | null>(null);
  return (
    <div className="max-w-xs space-y-3">
      <CurrencyInput label="請求金額（税込）" value={amount} onChange={setAmount} suffix="円" prefix="" min={1} max={10_000_000} />
      <CurrencyInput label="為替レート" value={rate} onChange={setRate} prefix="$1 =" suffix="円" decimals={2} />
      <p className="text-xs text-slate-500">送信される値: {JSON.stringify({ amount, rate })}</p>
    </div>
  );
}
