import { useState } from "react";
import { Autocomplete } from "./Autocomplete";

const STATIONS = [
  "東京",
  "東京テレポート",
  "東陽町",
  "新宿",
  "新橋",
  "新大阪",
  "渋谷",
  "品川",
  "博多",
  "熊本",
  "名古屋",
  "京都",
];

export default function Demo() {
  const [value, setValue] = useState("");
  const [picked, setPicked] = useState("");
  return (
    <div className="max-w-xs space-y-3">
      <Autocomplete
        label="出発駅"
        placeholder="駅名を入力（候補にない駅も可）"
        items={STATIONS}
        value={value}
        onChange={setValue}
        onItemSelect={setPicked}
        openOnFocus
      />
      <Autocomplete
        label="タグ"
        placeholder="例: React"
        items={[
          { value: "React", description: "UI ライブラリ" },
          { value: "Remix", description: "Web フレームワーク" },
          { value: "Redux", description: "状態管理" },
          { value: "TypeScript" },
        ]}
        emptyText="候補はありません（そのまま新しいタグになります）"
      />
      <p className="text-xs text-slate-500">
        入力中の値: 「{value}」 / 最後に選んだ候補: 「{picked}」
      </p>
    </div>
  );
}
