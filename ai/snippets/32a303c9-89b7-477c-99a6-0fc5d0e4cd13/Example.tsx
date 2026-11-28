import { useState } from "react";
import { PhoneInput } from "./PhoneInput";

export default function Demo() {
  const [phone, setPhone] = useState("+819012345678");
  const [valid, setValid] = useState(true);
  return (
    <div className="flex max-w-sm flex-col gap-3">
      <PhoneInput
        label="携帯電話番号"
        value={phone}
        onChange={(e164, d) => {
          setPhone(e164);
          setValid(d.valid);
        }}
        description="国内の書き方（先頭の 0 付き）で入力できます。+81 から貼り付けても構いません"
      />
      <p className="text-sm text-slate-600">
        送信される値（E.164）:{" "}
        <code className="font-mono">{phone || "（未入力）"}</code>
        {phone && !valid && "（桁数を確認してください）"}
      </p>
    </div>
  );
}
