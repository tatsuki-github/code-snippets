import { useState } from "react";
import { TagInput } from "./TagInput";

export default function Demo() {
  const [tags, setTags] = useState(["react", "tailwind"]);

  return (
    <div className="max-w-md">
      <TagInput label="タグ" value={tags} onChange={setTags} maxTags={6} placeholder="タグを入力して Enter" />
    </div>
  );
}
