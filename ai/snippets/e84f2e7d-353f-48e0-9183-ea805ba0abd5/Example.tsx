import { useState } from "react";
import { GooeyInput } from "./GooeyInput";

export default function Demo() {
  const [query, setQuery] = useState("");
  return (
    <div className="space-y-4 rounded-xl bg-slate-100 p-8">
      <GooeyInput
        label="サイト内検索"
        placeholder="記事・タグを検索"
        onSubmit={setQuery}
      />
      <p className="text-sm text-slate-600">
        {query
          ? `「${query}」で検索しました`
          : "アイコンを押して検索語を入力し、Enter で検索します"}
      </p>
    </div>
  );
}
