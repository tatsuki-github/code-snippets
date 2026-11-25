import { useState } from "react";
import { extractMentions, Mentions, type MentionOption } from "./Mentions";

const people: MentionOption[] = [
  { value: "佐藤", description: "営業部" },
  { value: "鈴木", description: "開発部" },
  { value: "高橋", description: "総務部" },
];
const tags: MentionOption[] = [{ value: "至急" }, { value: "確認依頼" }, { value: "共有" }];

export default function Demo() {
  const [text, setText] = useState("");
  return (
    <div className="max-w-lg space-y-2">
      <label htmlFor="comment" className="block text-sm font-medium text-slate-800">
        コメント（@ で人、# でタグ）
      </label>
      <Mentions id="comment" value={text} onChange={setText} sources={{ "@": people, "#": tags }} placeholder="@佐藤 さん、#確認依頼 です" />
      <p className="text-sm text-slate-600">通知先: {extractMentions(text, people).join("、") || "なし"}</p>
    </div>
  );
}
