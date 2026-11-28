import { useState } from "react";
import { TagGroup, TagItem } from "./TagGroup";

const initial: TagItem[] = [
  { id: "react", label: "React" },
  { id: "ts", label: "TypeScript" },
  { id: "node", label: "Node.js" },
  { id: "py", label: "Python" },
  { id: "azure", label: "Azure" },
  { id: "legacy", label: "COBOL（受付終了）", disabled: true },
];

export default function Demo() {
  const [tags, setTags] = useState(initial);
  const [selected, setSelected] = useState<string[]>(["react", "ts"]);
  const [area, setArea] = useState<string[]>(["tokyo"]);
  return (
    <div className="flex max-w-lg flex-col gap-5">
      <TagGroup
        label="スキル（複数選択・Backspace で削除）"
        items={tags}
        selectionMode="multiple"
        selectedKeys={selected}
        onSelectionChange={setSelected}
        onRemove={(ids) => {
          setTags((t) => t.filter((x) => !ids.includes(x.id)));
          setSelected((s) => s.filter((x) => !ids.includes(x)));
        }}
        emptyText="スキルがありません"
      />
      <TagGroup
        label="勤務地（1 つ選択）"
        size="sm"
        items={[
          { id: "tokyo", label: "東京" },
          { id: "osaka", label: "大阪" },
          { id: "fukuoka", label: "福岡" },
          { id: "remote", label: "フルリモート" },
        ]}
        selectionMode="single"
        selectedKeys={area}
        onSelectionChange={setArea}
      />
      <button
        type="button"
        onClick={() => setTags(initial)}
        className="self-start rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
      >
        元に戻す
      </button>
    </div>
  );
}
