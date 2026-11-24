import { useState } from "react";
import { InlineEdit } from "./InlineEdit";

export default function Demo() {
  const [name, setName] = useState("2026年度 予算計画");
  const [memo, setMemo] = useState("");
  return (
    <div className="max-w-md space-y-3">
      <h2 className="text-lg font-semibold">
        <InlineEdit
          label="プロジェクト名"
          value={name}
          validate={(v) => (v ? (v.length > 40 ? "40 文字以内で入力してください" : null) : "必須です")}
          onSave={async (v) => {
            await new Promise((r) => setTimeout(r, 300)); // API 保存の代わり
            setName(v);
          }}
        />
      </h2>
      <InlineEdit label="メモ" value={memo} onSave={setMemo} multiline placeholder="メモを追加" />
    </div>
  );
}
