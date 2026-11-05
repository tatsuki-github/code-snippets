import { useState } from "react";
import { Chip } from "./Chip";

export default function Demo() {
  const [selected, setSelected] = useState<string[]>(["react"]);
  const [tags, setTags] = useState(["design", "ui", "docs"]);
  const toggle = (k: string) => setSelected((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["react", "vue", "svelte"].map((k) => (
          <Chip key={k} tone="blue" selected={selected.includes(k)} onClick={() => toggle(k)}>
            {k}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {tags.map((t) => (
          <Chip key={t} onDelete={() => setTags(tags.filter((x) => x !== t))}>
            {t}
          </Chip>
        ))}
        <Chip tone="green">公開</Chip>
        <Chip tone="red">期限切れ</Chip>
        <Chip tone="amber">レビュー待ち</Chip>
      </div>
    </div>
  );
}
