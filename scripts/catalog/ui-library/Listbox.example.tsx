import { useState } from "react";
import { Listbox, ListboxOption } from "./Listbox";

const FOLDERS: ListboxOption[] = [
  { value: "inbox", label: "受信トレイ", group: "フォルダ" },
  { value: "archive", label: "アーカイブ", group: "フォルダ" },
  { value: "spam", label: "迷惑メール", group: "フォルダ", disabled: true },
  {
    value: "work",
    label: "仕事",
    group: "ラベル",
    description: "サンプル株式会社",
  },
  { value: "family", label: "家族", group: "ラベル" },
  { value: "travel", label: "旅行", group: "ラベル" },
];

const FRUITS: ListboxOption[] = [
  "りんご",
  "みかん",
  "ぶどう",
  "もも",
  "Banana",
  "Cherry",
  "Mango",
].map((label) => ({ value: label, label }));

export default function Demo() {
  const [folder, setFolder] = useState(["inbox"]);
  const [fruits, setFruits] = useState<string[]>([]);
  return (
    <div className="grid max-w-2xl gap-6 md:grid-cols-2">
      <div className="space-y-2">
        <Listbox
          label="移動先（単一選択）"
          options={FOLDERS}
          value={folder}
          onChange={setFolder}
        />
        <p className="text-xs text-slate-500">選択: {folder.join(", ")}</p>
      </div>
      <div className="space-y-2">
        <Listbox
          label="好きな果物（複数選択・Ctrl+A）"
          selectionMode="multiple"
          options={FRUITS}
          value={fruits}
          onChange={setFruits}
        />
        <p className="text-xs text-slate-500">
          選択: {fruits.join(", ") || "なし"}（英字は先頭文字でジャンプ）
        </p>
      </div>
    </div>
  );
}
