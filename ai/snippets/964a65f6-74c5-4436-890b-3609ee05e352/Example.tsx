import { useState } from "react";
import { Textarea } from "./Textarea";

export default function Demo() {
  const [text, setText] = useState("");

  return (
    <div className="max-w-md space-y-4">
      <Textarea
        label="コメント"
        placeholder="入力すると高さが自動で伸びます"
        helperText="改行も使えます"
        maxLength={120}
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Textarea label="エラー例" error="入力は必須です" rows={2} value="" onChange={() => {}} />
    </div>
  );
}
