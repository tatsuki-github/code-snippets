import { useState } from "react";
import { OtpInput } from "./OtpInput";

export default function Demo() {
  const [code, setCode] = useState("");
  const [done, setDone] = useState("");

  return (
    <div className="space-y-3">
      <OtpInput value={code} onChange={setCode} onComplete={setDone} />
      <p className="text-sm text-slate-500">{done ? `入力完了: ${done}` : "6桁の数字を入力してください（貼り付け可）"}</p>
    </div>
  );
}
