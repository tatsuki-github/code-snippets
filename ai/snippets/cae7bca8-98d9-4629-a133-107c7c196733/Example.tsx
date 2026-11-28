import { useState } from "react";
import { MaskInput } from "./MaskInput";

export default function Demo() {
  const [zip, setZip] = useState({ value: "", raw: "", complete: false });
  const [date, setDate] = useState("2026/12/01");
  return (
    <div className="flex max-w-sm flex-col gap-4">
      <MaskInput
        label="郵便番号"
        mask="999-9999"
        value={zip.value}
        onChange={(value, raw, complete) => setZip({ value, raw, complete })}
        description={
          zip.complete
            ? `入力済み（${zip.raw}）`
            : "数字 7 桁（ハイフンは自動で入ります）"
        }
      />
      <MaskInput
        label="電話番号（米国式）"
        mask="(999) 999-9999"
        defaultValue="2125550123"
      />
      <MaskInput
        label="日付"
        mask="9999/99/99"
        value={date}
        onChange={setDate}
        placeholder="yyyy/mm/dd"
      />
      <MaskInput
        label="会員コード"
        mask="aa-9999"
        description="英字 2 文字＋数字 4 桁（全角でも入力できます）"
      />
    </div>
  );
}
